import io
import re
import uuid
from datetime import UTC, datetime, time, timedelta
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

import qrcode
import qrcode.image.svg
from sqlalchemy import delete, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.exceptions import AppError
from app.core.security import generate_opaque_token, hash_opaque_token, hash_password
from app.modules.analytics.service import record_analytics_event
from app.modules.audit.service import record_audit
from app.modules.clinics.models import (
    Clinic,
    ClinicInvitation,
    ClinicMembership,
    ClinicOperatingHour,
    ClinicSetting,
)
from app.modules.clinics.schemas import (
    ClinicProfileSchema,
    ClinicSettingsSchema,
    CreateClinicRequest,
    OperatingHourItem,
    UpdateClinicRequest,
    UpdateClinicSettingsRequest,
)
from app.modules.identity.models import User
from app.modules.identity.permissions import resolve_permissions


def _slugify(name: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    return base[:60] or "clinic"


def _validate_timezone(tz: str) -> str:
    try:
        ZoneInfo(tz)
        return tz
    except ZoneInfoNotFoundError as exc:
        raise AppError("INVALID_TIMEZONE", f"Unsupported IANA timezone: {tz}", status_code=422) from exc


async def _ensure_unique_slug(db: AsyncSession, requested_slug: str | None, name: str) -> str:
    candidate = requested_slug.lower() if requested_slug else _slugify(name)
    exists = (await db.execute(select(Clinic.id).where(Clinic.slug == candidate))).scalar_one_or_none()
    if not exists:
        return candidate
    if requested_slug:
        raise AppError("SLUG_TAKEN", "This clinic URL slug is already in use.", status_code=409)
    for _ in range(5):
        suffix = uuid.uuid4().hex[:5]
        trial = f"{candidate[:54]}-{suffix}"
        if not (await db.execute(select(Clinic.id).where(Clinic.slug == trial))).scalar_one_or_none():
            return trial
    raise AppError("SLUG_GENERATION_FAILED", "Could not allocate a unique clinic URL slug.", status_code=409)


async def build_clinic_profile(db: AsyncSession, clinic: Clinic) -> ClinicProfileSchema:
    settings_row = (
        await db.execute(select(ClinicSetting).where(ClinicSetting.clinic_id == clinic.id))
    ).scalar_one_or_none()
    hours_rows = (
        (
            await db.execute(
                select(ClinicOperatingHour)
                .where(ClinicOperatingHour.clinic_id == clinic.id)
                .order_by(ClinicOperatingHour.weekday.asc(), ClinicOperatingHour.opens_at.asc())
            )
        )
        .scalars()
        .all()
    )

    return ClinicProfileSchema(
        id=clinic.id,
        name=clinic.name,
        slug=clinic.slug,
        specialty=clinic.specialty,
        public_phone=clinic.public_phone,
        public_instructions=clinic.public_instructions,
        owner_user_id=clinic.owner_user_id,
        address_line=clinic.address_line,
        locality=clinic.locality,
        city=clinic.city,
        state=clinic.state,
        postal_code=clinic.postal_code,
        country_code=clinic.country_code,
        timezone=clinic.timezone,
        status=clinic.status,
        created_at=clinic.created_at,
        settings=(
            ClinicSettingsSchema(
                clinic_id=settings_row.clinic_id,
                booking_mode=settings_row.booking_mode,
                require_booking_approval=settings_row.require_booking_approval,
                allow_walk_ins=settings_row.allow_walk_ins,
                token_prefix=settings_row.token_prefix,
                public_tracking_enabled=settings_row.public_tracking_enabled,
                auto_start_on_call=settings_row.auto_start_on_call,
                default_language=settings_row.default_language,
            )
            if settings_row
            else None
        ),
        operating_hours=[
            OperatingHourItem(
                weekday=h.weekday,
                opens_at=h.opens_at,
                closes_at=h.closes_at,
                is_closed=h.is_closed,
            )
            for h in hours_rows
        ],
    )


async def create_clinic(
    db: AsyncSession,
    *,
    owner: User,
    payload: CreateClinicRequest,
    ip_address: str | None = None,
) -> ClinicProfileSchema:
    tz = _validate_timezone(payload.timezone)
    slug = await _ensure_unique_slug(db, payload.slug, payload.name)
    initial_status = "published" if payload.publish_immediately else "draft"

    clinic = Clinic(
        name=payload.name.strip(),
        slug=slug,
        specialty=payload.specialty,
        public_phone=payload.public_phone,
        public_instructions=payload.public_instructions,
        owner_user_id=owner.id,
        address_line=payload.address_line,
        locality=payload.locality,
        city=payload.city,
        state=payload.state,
        postal_code=payload.postal_code,
        country_code=payload.country_code.upper(),
        timezone=tz,
        status=initial_status,
    )
    db.add(clinic)
    await db.flush()

    db.add(ClinicSetting(clinic_id=clinic.id))
    for weekday in range(7):
        is_sun = weekday == 6
        db.add(
            ClinicOperatingHour(
                clinic_id=clinic.id,
                weekday=weekday,
                opens_at=None if is_sun else time(9, 0),
                closes_at=None if is_sun else time(18, 0),
                is_closed=is_sun,
            )
        )

    db.add(
        ClinicMembership(
            clinic_id=clinic.id,
            user_id=owner.id,
            role="owner",
            status="active",
            joined_at=datetime.now(UTC),
        )
    )

    await record_audit(
        db,
        clinic_id=clinic.id,
        actor_user_id=owner.id,
        action="clinic.created",
        resource_type="clinic",
        resource_id=clinic.id,
        after_data={"slug": clinic.slug, "status": clinic.status, "timezone": clinic.timezone},
        ip_address=ip_address,
    )
    await record_analytics_event(
        db,
        event_name="clinic.created",
        clinic_id=clinic.id,
        actor_user_id=owner.id,
        properties={"creation_source": "web", "initial_status": initial_status},
    )
    await db.commit()
    return await build_clinic_profile(db, clinic)


async def list_user_clinics(db: AsyncSession, user: User) -> list[ClinicProfileSchema]:
    stmt = (
        select(Clinic)
        .join(ClinicMembership, ClinicMembership.clinic_id == Clinic.id)
        .where(
            ClinicMembership.user_id == user.id,
            ClinicMembership.status == "active",
            Clinic.status != "archived",
        )
        .order_by(Clinic.created_at.asc())
    )
    clinics = (await db.execute(stmt)).scalars().all()
    return [await build_clinic_profile(db, c) for c in clinics]


async def update_clinic(
    db: AsyncSession,
    *,
    clinic: Clinic,
    actor: User,
    payload: UpdateClinicRequest,
    ip_address: str | None = None,
) -> ClinicProfileSchema:
    before: dict = {}
    after: dict = {}
    updates = payload.model_dump(exclude_unset=True)
    if "timezone" in updates and updates["timezone"] is not None:
        updates["timezone"] = _validate_timezone(updates["timezone"])
    for field, val in updates.items():
        old_val = getattr(clinic, field)
        if old_val != val:
            before[field] = old_val
            after[field] = val
            setattr(clinic, field, val.strip() if isinstance(val, str) else val)

    if after:
        await record_audit(
            db,
            clinic_id=clinic.id,
            actor_user_id=actor.id,
            action="clinic.updated",
            resource_type="clinic",
            resource_id=clinic.id,
            before_data=before,
            after_data=after,
            ip_address=ip_address,
        )
        await db.commit()
        await db.refresh(clinic)
    return await build_clinic_profile(db, clinic)


async def set_clinic_status(
    db: AsyncSession,
    *,
    clinic: Clinic,
    actor: User,
    new_status: str,
    ip_address: str | None = None,
) -> ClinicProfileSchema:
    if clinic.status == "suspended" and new_status in ("published", "paused"):
        raise AppError("CLINIC_SUSPENDED", "Suspended clinics cannot self-publish.", status_code=403)
    prev = clinic.status
    clinic.status = new_status
    await record_audit(
        db,
        clinic_id=clinic.id,
        actor_user_id=actor.id,
        action=f"clinic.status.{new_status}",
        resource_type="clinic",
        resource_id=clinic.id,
        before_data={"status": prev},
        after_data={"status": new_status},
        ip_address=ip_address,
    )
    if new_status == "published" and prev == "draft":
        await record_analytics_event(
            db,
            event_name="clinic.onboarding_completed",
            clinic_id=clinic.id,
            actor_user_id=actor.id,
        )
    await db.commit()
    await db.refresh(clinic)
    return await build_clinic_profile(db, clinic)


async def update_clinic_settings(
    db: AsyncSession,
    *,
    clinic: Clinic,
    actor: User,
    payload: UpdateClinicSettingsRequest,
    ip_address: str | None = None,
) -> ClinicSettingsSchema:
    settings_row = (
        await db.execute(select(ClinicSetting).where(ClinicSetting.clinic_id == clinic.id))
    ).scalar_one_or_none()
    if not settings_row:
        settings_row = ClinicSetting(clinic_id=clinic.id)
        db.add(settings_row)
        await db.flush()

    updates = payload.model_dump(exclude_unset=True)
    before = {}
    after = {}
    for k, v in updates.items():
        old = getattr(settings_row, k)
        if old != v:
            before[k] = old
            after[k] = v
            setattr(settings_row, k, v)

    if after:
        await record_audit(
            db,
            clinic_id=clinic.id,
            actor_user_id=actor.id,
            action="clinic.settings.updated",
            resource_type="clinic_settings",
            resource_id=clinic.id,
            before_data=before,
            after_data=after,
            ip_address=ip_address,
        )
        await db.commit()
        await db.refresh(settings_row)

    return ClinicSettingsSchema(
        clinic_id=settings_row.clinic_id,
        booking_mode=settings_row.booking_mode,
        require_booking_approval=settings_row.require_booking_approval,
        allow_walk_ins=settings_row.allow_walk_ins,
        token_prefix=settings_row.token_prefix,
        public_tracking_enabled=settings_row.public_tracking_enabled,
        auto_start_on_call=settings_row.auto_start_on_call,
        default_language=settings_row.default_language,
    )


async def replace_operating_hours(
    db: AsyncSession,
    *,
    clinic: Clinic,
    actor: User,
    hours: list[OperatingHourItem],
) -> list[OperatingHourItem]:
    for h in hours:
        if not h.is_closed:
            if not h.opens_at or not h.closes_at or h.opens_at >= h.closes_at:
                raise AppError(
                    "INVALID_OPERATING_HOURS",
                    "Opening time must be earlier than closing time for open days.",
                    status_code=422,
                )

    await db.execute(delete(ClinicOperatingHour).where(ClinicOperatingHour.clinic_id == clinic.id))
    for h in hours:
        db.add(
            ClinicOperatingHour(
                clinic_id=clinic.id,
                weekday=h.weekday,
                opens_at=None if h.is_closed else h.opens_at,
                closes_at=None if h.is_closed else h.closes_at,
                is_closed=h.is_closed,
            )
        )
    await record_audit(
        db,
        clinic_id=clinic.id,
        actor_user_id=actor.id,
        action="clinic.operating_hours.updated",
        resource_type="clinic",
        resource_id=clinic.id,
    )
    await db.commit()
    return hours


def build_clinic_qr_payload(clinic: Clinic) -> dict:
    base = get_settings().web_base_url.rstrip("/")
    public_url = f"{base}/c/{clinic.slug}"
    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=10,
        border=4,
    )
    qr.add_data(public_url)
    qr.make(fit=True)
    img = qr.make_image(image_factory=qrcode.image.svg.SvgPathImage)
    buf = io.BytesIO()
    img.save(buf)
    svg_markup = buf.getvalue().decode("utf-8")
    return {
        "clinic_id": str(clinic.id),
        "clinic_name": clinic.name,
        "slug": clinic.slug,
        "public_url": public_url,
        "qr_svg": svg_markup,
    }


def _is_email_delivery_configured() -> bool:
    settings = get_settings()
    return settings.email_provider == "smtp" and bool(settings.smtp_host.strip())


def _extract_bundle(role: str, overrides: dict | None) -> str | None:
    if role != "receptionist" or not overrides:
        return None
    bundle = overrides.get("bundle")
    return bundle if isinstance(bundle, str) else "basic"


async def list_clinic_members(db: AsyncSession, clinic_id: uuid.UUID) -> list[dict]:
    stmt = (
        select(ClinicMembership, User)
        .join(User, User.id == ClinicMembership.user_id)
        .where(ClinicMembership.clinic_id == clinic_id)
        .order_by(ClinicMembership.created_at.asc())
    )
    rows = (await db.execute(stmt)).all()
    return [
        {
            "membership_id": str(m.id),
            "user_id": str(u.id),
            "full_name": u.full_name,
            "email": u.email,
            "phone_e164": u.phone_e164,
            "role": m.role,
            "status": m.status,
            "permission_bundle": _extract_bundle(m.role, m.permission_overrides),
            "permission_overrides": m.permission_overrides,
            "permissions": resolve_permissions(m.role, m.permission_overrides),
            "joined_at": m.joined_at.isoformat() if m.joined_at else None,
        }
        for m, u in rows
    ]


async def list_clinic_invitations(db: AsyncSession, clinic_id: uuid.UUID) -> list[dict]:
    rows = (
        (
            await db.execute(
                select(ClinicInvitation)
                .where(ClinicInvitation.clinic_id == clinic_id)
                .order_by(ClinicInvitation.created_at.desc())
            )
        )
        .scalars()
        .all()
    )
    now = datetime.now(UTC)
    items: list[dict] = []
    for r in rows:
        effective_status = "expired" if r.status == "pending" and r.expires_at <= now else r.status
        items.append(
            {
                "id": str(r.id),
                "full_name": r.full_name,
                "email": r.email,
                "phone_e164": r.phone_e164,
                "role": r.role,
                "permission_bundle": _extract_bundle(r.role, r.permission_overrides),
                "status": effective_status,
                "expires_at": r.expires_at.isoformat(),
                "accepted_at": r.accepted_at.isoformat() if r.accepted_at else None,
                "created_at": r.created_at.isoformat(),
            }
        )
    return items


async def create_staff_invitation(
    db: AsyncSession,
    *,
    clinic: Clinic,
    actor: User,
    full_name: str | None,
    email: str | None,
    phone_e164: str | None,
    role: str,
    permission_bundle: str | None,
) -> dict:
    normalized_email = email.strip().lower() if email else None
    normalized_phone = phone_e164.strip() if phone_e164 else None
    cleaned_name = full_name.strip() if full_name else None

    if not normalized_email and not normalized_phone:
        raise AppError("INVITEE_CONTACT_REQUIRED", "Provide either an email or phone number.", status_code=422)

    if role == "receptionist" and not normalized_email:
        raise AppError(
            "RECEPTIONIST_EMAIL_REQUIRED",
            "An email address is required so the receptionist can sign in securely.",
            status_code=422,
        )

    # Prevent duplicate active/suspended clinic memberships
    contact_filters = []
    if normalized_email:
        contact_filters.append(func.lower(User.email) == normalized_email)
    if normalized_phone:
        contact_filters.append(User.phone_e164 == normalized_phone)

    if contact_filters:
        existing_member = (
            await db.execute(
                select(ClinicMembership, User)
                .join(User, User.id == ClinicMembership.user_id)
                .where(
                    ClinicMembership.clinic_id == clinic.id,
                    ClinicMembership.status.in_(("active", "suspended", "invited")),
                    or_(*contact_filters),
                )
            )
        ).first()
        if existing_member:
            raise AppError(
                "STAFF_ALREADY_EXISTS",
                "A staff member with this email or mobile number already belongs to this clinic.",
                status_code=409,
            )

    # Prevent duplicate unexpired pending invitations
    now = datetime.now(UTC)
    inv_filters = []
    if normalized_email:
        inv_filters.append(func.lower(ClinicInvitation.email) == normalized_email)
    if normalized_phone:
        inv_filters.append(ClinicInvitation.phone_e164 == normalized_phone)

    if inv_filters:
        pending_inv = (
            await db.execute(
                select(ClinicInvitation).where(
                    ClinicInvitation.clinic_id == clinic.id,
                    ClinicInvitation.status == "pending",
                    ClinicInvitation.expires_at > now,
                    or_(*inv_filters),
                )
            )
        ).scalar_one_or_none()
        if pending_inv:
            raise AppError(
                "INVITATION_ALREADY_PENDING",
                "An invitation is already pending for this email or mobile number.",
                status_code=409,
            )

    raw_token = generate_opaque_token(24)
    overrides = {"bundle": permission_bundle or "basic"} if role == "receptionist" else None
    inv = ClinicInvitation(
        clinic_id=clinic.id,
        full_name=cleaned_name,
        email=normalized_email,
        phone_e164=normalized_phone,
        role=role,
        permission_overrides=overrides,
        token_hash=hash_opaque_token(raw_token),
        invited_by_user_id=actor.id,
        status="pending",
        expires_at=now + timedelta(days=7),
    )
    db.add(inv)
    await db.flush()
    await record_audit(
        db,
        clinic_id=clinic.id,
        actor_user_id=actor.id,
        action="staff.invited",
        resource_type="clinic_invitation",
        resource_id=inv.id,
        after_data={"role": role},
    )
    await record_analytics_event(
        db,
        event_name="staff.invited",
        clinic_id=clinic.id,
        actor_user_id=actor.id,
        properties={"role": role},
    )
    await db.commit()

    invite_url = f"{get_settings().web_base_url.rstrip('/')}/invitations/{raw_token}"
    delivery_configured = _is_email_delivery_configured()
    return {
        "invitation_id": str(inv.id),
        "full_name": inv.full_name,
        "email": inv.email,
        "phone_e164": inv.phone_e164,
        "role": inv.role,
        "permission_bundle": _extract_bundle(inv.role, inv.permission_overrides),
        "status": inv.status,
        "expires_at": inv.expires_at.isoformat(),
        "invite_token": raw_token,
        "invite_url": invite_url,
        "delivery_configured": delivery_configured,
        "delivery_channel": "smtp" if delivery_configured else "manual_link",
    }


async def resend_staff_invitation(
    db: AsyncSession,
    *,
    clinic: Clinic,
    actor: User,
    invitation_id: uuid.UUID,
) -> dict:
    inv = (
        await db.execute(
            select(ClinicInvitation).where(
                ClinicInvitation.id == invitation_id,
                ClinicInvitation.clinic_id == clinic.id,
            )
        )
    ).scalar_one_or_none()
    if not inv:
        raise AppError("INVITATION_NOT_FOUND", "Invitation not found.", status_code=404)
    if inv.status == "accepted":
        raise AppError("INVITATION_ALREADY_ACCEPTED", "This invitation has already been accepted.", status_code=409)
    if inv.status == "revoked":
        raise AppError("INVITATION_REVOKED", "Revoked invitations cannot be resent. Create a new invitation.", status_code=409)

    raw_token = generate_opaque_token(24)
    now = datetime.now(UTC)
    inv.token_hash = hash_opaque_token(raw_token)
    inv.status = "pending"
    inv.expires_at = now + timedelta(days=7)

    await record_audit(
        db,
        clinic_id=clinic.id,
        actor_user_id=actor.id,
        action="staff.invitation_resent",
        resource_type="clinic_invitation",
        resource_id=inv.id,
        after_data={"role": inv.role},
    )
    await db.commit()

    invite_url = f"{get_settings().web_base_url.rstrip('/')}/invitations/{raw_token}"
    delivery_configured = _is_email_delivery_configured()
    return {
        "invitation_id": str(inv.id),
        "full_name": inv.full_name,
        "email": inv.email,
        "phone_e164": inv.phone_e164,
        "role": inv.role,
        "permission_bundle": _extract_bundle(inv.role, inv.permission_overrides),
        "status": inv.status,
        "expires_at": inv.expires_at.isoformat(),
        "invite_token": raw_token,
        "invite_url": invite_url,
        "delivery_configured": delivery_configured,
        "delivery_channel": "smtp" if delivery_configured else "manual_link",
    }


async def revoke_staff_invitation(
    db: AsyncSession,
    *,
    clinic: Clinic,
    actor: User,
    invitation_id: uuid.UUID,
) -> dict:
    inv = (
        await db.execute(
            select(ClinicInvitation).where(
                ClinicInvitation.id == invitation_id,
                ClinicInvitation.clinic_id == clinic.id,
            )
        )
    ).scalar_one_or_none()
    if not inv:
        raise AppError("INVITATION_NOT_FOUND", "Invitation not found.", status_code=404)
    if inv.status == "accepted":
        raise AppError("INVITATION_ALREADY_ACCEPTED", "Accepted invitations cannot be revoked.", status_code=409)

    inv.status = "revoked"
    await record_audit(
        db,
        clinic_id=clinic.id,
        actor_user_id=actor.id,
        action="staff.invitation_revoked",
        resource_type="clinic_invitation",
        resource_id=inv.id,
    )
    await db.commit()
    return {"invitation_id": str(inv.id), "status": inv.status}


async def get_public_invitation_preview(db: AsyncSession, raw_token: str) -> dict:
    token_hash = hash_opaque_token(raw_token)
    row = (
        await db.execute(
            select(ClinicInvitation, Clinic)
            .join(Clinic, Clinic.id == ClinicInvitation.clinic_id)
            .where(ClinicInvitation.token_hash == token_hash)
        )
    ).first()
    if not row:
        raise AppError("INVALID_INVITATION", "Invitation link is invalid.", status_code=404)

    inv, clinic = row
    now = datetime.now(UTC)
    effective_status = "expired" if inv.status == "pending" and inv.expires_at <= now else inv.status

    has_existing_account = False
    if inv.email:
        existing_user = (
            await db.execute(select(User.id).where(func.lower(User.email) == inv.email.lower()))
        ).scalar_one_or_none()
        has_existing_account = existing_user is not None

    return {
        "clinic_name": clinic.name,
        "clinic_city": clinic.city,
        "role": inv.role,
        "full_name": inv.full_name,
        "email": inv.email,
        "phone_e164": inv.phone_e164,
        "status": effective_status,
        "expires_at": inv.expires_at.isoformat(),
        "has_existing_account": has_existing_account,
    }


async def activate_staff_invitation(
    db: AsyncSession,
    *,
    raw_token: str,
    full_name: str,
    password: str,
    phone_e164: str | None = None,
    user_agent: str | None = None,
    ip_address: str | None = None,
) -> tuple[dict, str, str, str]:
    from app.modules.identity.service import _issue_session_tokens, build_user_profile

    token_hash = hash_opaque_token(raw_token)
    now = datetime.now(UTC)
    inv = (
        await db.execute(select(ClinicInvitation).where(ClinicInvitation.token_hash == token_hash))
    ).scalar_one_or_none()
    if not inv:
        raise AppError("INVALID_INVITATION", "Invitation link is invalid.", status_code=404)
    if inv.status == "revoked":
        raise AppError("INVITATION_REVOKED", "This invitation has been revoked by the clinic.", status_code=400)
    if inv.status == "accepted":
        raise AppError("INVITATION_ALREADY_ACCEPTED", "This invitation has already been used.", status_code=409)
    if inv.status != "pending" or inv.expires_at <= now:
        if inv.status == "pending":
            inv.status = "expired"
            await db.commit()
        raise AppError("INVITATION_EXPIRED", "This invitation has expired. Ask the clinic owner to resend it.", status_code=400)
    if not inv.email:
        raise AppError("INVITATION_EMAIL_MISSING", "This invitation requires an email address.", status_code=400)

    normalized_email = inv.email.strip().lower()
    existing_user = (
        await db.execute(select(User).where(func.lower(User.email) == normalized_email))
    ).scalar_one_or_none()
    if existing_user:
        raise AppError(
            "ACCOUNT_EXISTS_SIGN_IN_REQUIRED",
            "An account with this email already exists. Please sign in to accept this clinic invitation.",
            status_code=409,
        )

    final_phone = phone_e164 or inv.phone_e164
    if final_phone:
        phone_taken = (
            await db.execute(select(User.id).where(User.phone_e164 == final_phone))
        ).scalar_one_or_none()
        if phone_taken:
            raise AppError(
                "PHONE_ALREADY_REGISTERED",
                "This mobile number is already registered to another account. Please sign in or use a different number.",
                status_code=409,
            )

    user = User(
        full_name=full_name.strip(),
        email=normalized_email,
        phone_e164=final_phone,
        password_hash=hash_password(password),
        auth_provider="password",
        status="active",
        email_verified_at=now,
    )
    db.add(user)
    await db.flush()

    membership = ClinicMembership(
        clinic_id=inv.clinic_id,
        user_id=user.id,
        role=inv.role,
        status="active",
        permission_overrides=inv.permission_overrides,
        invited_by_user_id=inv.invited_by_user_id,
        joined_at=now,
    )
    db.add(membership)
    await db.flush()

    inv.status = "accepted"
    inv.accepted_at = now

    await record_audit(
        db,
        clinic_id=inv.clinic_id,
        actor_user_id=user.id,
        action="staff.invitation_activated",
        resource_type="clinic_membership",
        resource_id=membership.id,
        after_data={"role": membership.role},
        ip_address=ip_address,
    )
    access_token, refresh_token, csrf_token, expires_in = await _issue_session_tokens(
        db, user, user_agent=user_agent, ip_address=ip_address
    )
    await db.commit()
    profile = await build_user_profile(db, user)
    return (
        {
            "clinic_id": str(inv.clinic_id),
            "membership_id": str(membership.id),
            "role": membership.role,
            "access_token": access_token,
            "refresh_token": refresh_token,
            "token_type": "bearer",
            "expires_in": expires_in,
            "user": profile.model_dump(mode="json"),
        },
        access_token,
        refresh_token,
        csrf_token,
    )


async def accept_staff_invitation(
    db: AsyncSession,
    *,
    user: User,
    raw_token: str,
) -> dict:
    token_hash = hash_opaque_token(raw_token)
    now = datetime.now(UTC)
    inv = (
        await db.execute(select(ClinicInvitation).where(ClinicInvitation.token_hash == token_hash))
    ).scalar_one_or_none()
    if not inv or inv.status != "pending" or inv.expires_at <= now:
        raise AppError("INVALID_INVITATION", "Invitation is invalid or expired.", status_code=400)

    if inv.email and user.email and inv.email.lower() != user.email.lower():
        raise AppError(
            "INVITATION_EMAIL_MISMATCH",
            "This invitation was issued to a different email address.",
            status_code=403,
        )

    existing = (
        await db.execute(
            select(ClinicMembership).where(
                ClinicMembership.clinic_id == inv.clinic_id,
                ClinicMembership.user_id == user.id,
            )
        )
    ).scalar_one_or_none()

    if existing:
        existing.role = inv.role
        existing.status = "active"
        existing.permission_overrides = inv.permission_overrides
        existing.joined_at = existing.joined_at or now
        membership = existing
    else:
        membership = ClinicMembership(
            clinic_id=inv.clinic_id,
            user_id=user.id,
            role=inv.role,
            status="active",
            permission_overrides=inv.permission_overrides,
            invited_by_user_id=inv.invited_by_user_id,
            joined_at=now,
        )
        db.add(membership)
        await db.flush()

    inv.status = "accepted"
    inv.accepted_at = now

    await record_audit(
        db,
        clinic_id=inv.clinic_id,
        actor_user_id=user.id,
        action="staff.invitation_accepted",
        resource_type="clinic_membership",
        resource_id=membership.id,
        after_data={"role": membership.role},
    )
    await db.commit()
    return {"clinic_id": str(inv.clinic_id), "membership_id": str(membership.id), "role": membership.role}


async def update_clinic_membership(
    db: AsyncSession,
    *,
    clinic: Clinic,
    actor: User,
    membership_id: uuid.UUID,
    role: str | None,
    status: str | None,
    permission_bundle: str | None,
) -> dict:
    membership = (
        await db.execute(
            select(ClinicMembership).where(
                ClinicMembership.id == membership_id,
                ClinicMembership.clinic_id == clinic.id,
            )
        )
    ).scalar_one_or_none()
    if not membership:
        raise AppError("MEMBERSHIP_NOT_FOUND", "Clinic membership not found.", status_code=404)
    if membership.role == "owner":
        raise AppError("OWNER_PROTECTED", "Clinic owner membership cannot be modified here.", status_code=409)

    before = {"role": membership.role, "status": membership.status}
    if role:
        membership.role = role
    if status:
        membership.status = status
    if permission_bundle and membership.role == "receptionist":
        membership.permission_overrides = {"bundle": permission_bundle}

    after = {"role": membership.role, "status": membership.status}
    await record_audit(
        db,
        clinic_id=clinic.id,
        actor_user_id=actor.id,
        action="staff.membership_updated",
        resource_type="clinic_membership",
        resource_id=membership.id,
        before_data=before,
        after_data=after,
    )
    if status == "revoked":
        await record_analytics_event(
            db,
            event_name="staff.membership_revoked",
            clinic_id=clinic.id,
            actor_user_id=actor.id,
            properties={"role": membership.role},
        )
    await db.commit()
    return {
        "membership_id": str(membership.id),
        "role": membership.role,
        "status": membership.status,
        "permissions": resolve_permissions(membership.role, membership.permission_overrides),
    }
