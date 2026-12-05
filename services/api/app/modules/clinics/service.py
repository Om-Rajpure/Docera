import io
import re
import uuid
from datetime import UTC, datetime, time, timedelta
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

import qrcode
import qrcode.image.svg
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.exceptions import AppError
from app.core.security import generate_opaque_token, hash_opaque_token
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
            "role": m.role,
            "status": m.status,
            "permission_overrides": m.permission_overrides,
            "permissions": resolve_permissions(m.role, m.permission_overrides),
            "joined_at": m.joined_at.isoformat() if m.joined_at else None,
        }
        for m, u in rows
    ]


async def create_staff_invitation(
    db: AsyncSession,
    *,
    clinic: Clinic,
    actor: User,
    email: str | None,
    phone_e164: str | None,
    role: str,
    permission_bundle: str | None,
) -> dict:
    if not email and not phone_e164:
        raise AppError("INVITEE_CONTACT_REQUIRED", "Provide either an email or phone number.", status_code=422)

    raw_token = generate_opaque_token(24)
    overrides = {"bundle": permission_bundle} if role == "receptionist" and permission_bundle else None
    inv = ClinicInvitation(
        clinic_id=clinic.id,
        email=email.strip().lower() if email else None,
        phone_e164=phone_e164,
        role=role,
        permission_overrides=overrides,
        token_hash=hash_opaque_token(raw_token),
        invited_by_user_id=actor.id,
        status="pending",
        expires_at=datetime.now(UTC) + timedelta(days=7),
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
    return {
        "invitation_id": str(inv.id),
        "role": inv.role,
        "status": inv.status,
        "expires_at": inv.expires_at.isoformat(),
        "invite_token": raw_token,
        "invite_url": invite_url,
    }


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
