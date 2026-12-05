import logging
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.exceptions import AppError
from app.core.security import (
    create_access_token,
    generate_opaque_token,
    hash_ip,
    hash_opaque_token,
    hash_password,
    verify_password,
)
from app.modules.analytics.service import record_analytics_event
from app.modules.audit.service import record_audit
from app.modules.clinics.models import Clinic, ClinicMembership
from app.modules.identity.models import (
    AuthSession,
    DeviceToken,
    PlatformAdminMembership,
    User,
    VerificationToken,
)
from app.modules.identity.permissions import resolve_permissions
from app.modules.identity.schemas import (
    ClinicMembershipSummarySchema,
    UserProfileSchema,
)

logger = logging.getLogger(__name__)


async def build_user_profile(db: AsyncSession, user: User) -> UserProfileSchema:
    stmt = (
        select(ClinicMembership, Clinic)
        .join(Clinic, Clinic.id == ClinicMembership.clinic_id)
        .where(
            ClinicMembership.user_id == user.id,
            ClinicMembership.status == "active",
            Clinic.status != "archived",
        )
        .order_by(Clinic.created_at.asc())
    )
    rows = (await db.execute(stmt)).all()
    memberships = [
        ClinicMembershipSummarySchema(
            membership_id=m.id,
            clinic_id=c.id,
            clinic_name=c.name,
            clinic_slug=c.slug,
            clinic_status=c.status,
            role=m.role,
            status=m.status,
            permissions=resolve_permissions(m.role, m.permission_overrides),
        )
        for m, c in rows
    ]

    admin_row = (
        await db.execute(
            select(PlatformAdminMembership).where(
                PlatformAdminMembership.user_id == user.id,
                PlatformAdminMembership.status == "active",
            )
        )
    ).scalar_one_or_none()

    return UserProfileSchema(
        id=user.id,
        full_name=user.full_name,
        email=user.email,
        phone_e164=user.phone_e164,
        status=user.status,
        email_verified_at=user.email_verified_at,
        platform_role=admin_row.platform_role if admin_row else None,
        memberships=memberships,
    )


async def _issue_session_tokens(
    db: AsyncSession,
    user: User,
    *,
    user_agent: str | None = None,
    ip_address: str | None = None,
) -> tuple[str, str, str, int]:
    settings = get_settings()
    refresh_token = generate_opaque_token(32)
    csrf_token = generate_opaque_token(24)
    expires_at = datetime.now(UTC) + timedelta(days=settings.refresh_token_expire_days)
    session = AuthSession(
        user_id=user.id,
        refresh_token_hash=hash_opaque_token(refresh_token),
        csrf_token=csrf_token,
        user_agent=(user_agent or "")[:255] or None,
        ip_hash=hash_ip(ip_address),
        expires_at=expires_at,
    )
    db.add(session)
    await db.flush()
    access_token = create_access_token(
        str(user.id),
        {"sid": str(session.id)},
    )
    return access_token, refresh_token, csrf_token, settings.access_token_expire_minutes * 60


async def register_user(
    db: AsyncSession,
    *,
    full_name: str,
    email: str,
    password: str,
    phone_e164: str | None = None,
    user_agent: str | None = None,
    ip_address: str | None = None,
    app_platform: str = "web",
) -> tuple[UserProfileSchema, str, str, str, int]:
    normalized_email = email.strip().lower()
    existing = (await db.execute(select(User).where(func.lower(User.email) == normalized_email))).scalar_one_or_none()
    if existing:
        raise AppError(
            "EMAIL_ALREADY_REGISTERED",
            "An account with this email already exists.",
            status_code=409,
        )

    if phone_e164:
        existing_phone = (await db.execute(select(User).where(User.phone_e164 == phone_e164))).scalar_one_or_none()
        if existing_phone:
            raise AppError(
                "PHONE_ALREADY_REGISTERED",
                "An account with this phone number already exists.",
                status_code=409,
            )

    user = User(
        full_name=full_name.strip(),
        email=normalized_email,
        phone_e164=phone_e164,
        password_hash=hash_password(password),
        auth_provider="password",
        status="active",
    )
    db.add(user)
    await db.flush()

    verify_token = generate_opaque_token(32)
    db.add(
        VerificationToken(
            user_id=user.id,
            purpose="email_verify",
            token_hash=hash_opaque_token(verify_token),
            expires_at=datetime.now(UTC) + timedelta(hours=24),
        )
    )
    await record_audit(
        db,
        clinic_id=None,
        actor_user_id=user.id,
        action="user.registered",
        resource_type="user",
        resource_id=user.id,
        after_data={"status": user.status, "auth_provider": "password"},
        ip_address=ip_address,
    )
    await record_analytics_event(
        db,
        event_name="account.registered",
        actor_user_id=user.id,
        properties={"auth_method": "password", "app_platform": app_platform},
    )

    access_token, refresh_token, csrf_token, expires_in = await _issue_session_tokens(
        db, user, user_agent=user_agent, ip_address=ip_address
    )
    await db.commit()
    if get_settings().app_env == "development":
        logger.info("Dev email verification created", extra={"extra_fields": {"user_id": str(user.id)}})
    profile = await build_user_profile(db, user)
    return profile, access_token, refresh_token, csrf_token, expires_in


async def login_user(
    db: AsyncSession,
    *,
    email: str,
    password: str,
    user_agent: str | None = None,
    ip_address: str | None = None,
) -> tuple[UserProfileSchema, str, str, str, int]:
    normalized_email = email.strip().lower()
    user = (await db.execute(select(User).where(func.lower(User.email) == normalized_email))).scalar_one_or_none()
    if not user or not user.password_hash or not verify_password(password, user.password_hash):
        raise AppError(
            "INVALID_CREDENTIALS",
            "Invalid email or password.",
            status_code=401,
        )
    if user.status != "active":
        raise AppError(
            "ACCOUNT_SUSPENDED",
            "This account is not active. Please contact support.",
            status_code=403,
        )

    access_token, refresh_token, csrf_token, expires_in = await _issue_session_tokens(
        db, user, user_agent=user_agent, ip_address=ip_address
    )
    await record_audit(
        db,
        clinic_id=None,
        actor_user_id=user.id,
        action="user.logged_in",
        resource_type="user",
        resource_id=user.id,
        ip_address=ip_address,
    )
    await db.commit()
    profile = await build_user_profile(db, user)
    return profile, access_token, refresh_token, csrf_token, expires_in


async def rotate_refresh_session(
    db: AsyncSession,
    *,
    refresh_token: str,
    user_agent: str | None = None,
    ip_address: str | None = None,
) -> tuple[UserProfileSchema, str, str, str, int]:
    token_hash = hash_opaque_token(refresh_token)
    session = (
        await db.execute(select(AuthSession).where(AuthSession.refresh_token_hash == token_hash))
    ).scalar_one_or_none()
    now = datetime.now(UTC)
    if not session or session.revoked_at is not None or session.expires_at <= now:
        raise AppError("INVALID_REFRESH_TOKEN", "Session expired or invalid.", status_code=401)

    user = (await db.execute(select(User).where(User.id == session.user_id))).scalar_one_or_none()
    if not user or user.status != "active":
        raise AppError("ACCOUNT_INACTIVE", "User account is inactive.", status_code=401)

    session.revoked_at = now
    access_token, new_refresh, csrf_token, expires_in = await _issue_session_tokens(
        db, user, user_agent=user_agent, ip_address=ip_address
    )
    await db.commit()
    profile = await build_user_profile(db, user)
    return profile, access_token, new_refresh, csrf_token, expires_in


async def logout_session(
    db: AsyncSession,
    *,
    session_id: uuid.UUID | None = None,
    refresh_token: str | None = None,
) -> None:
    now = datetime.now(UTC)
    if session_id:
        session = (await db.execute(select(AuthSession).where(AuthSession.id == session_id))).scalar_one_or_none()
        if session and session.revoked_at is None:
            session.revoked_at = now
    if refresh_token:
        token_hash = hash_opaque_token(refresh_token)
        session = (
            await db.execute(select(AuthSession).where(AuthSession.refresh_token_hash == token_hash))
        ).scalar_one_or_none()
        if session and session.revoked_at is None:
            session.revoked_at = now
    await db.commit()


async def request_password_reset(db: AsyncSession, *, email: str) -> str | None:
    normalized_email = email.strip().lower()
    user = (await db.execute(select(User).where(func.lower(User.email) == normalized_email))).scalar_one_or_none()
    if not user or user.status != "active":
        return None
    raw_token = generate_opaque_token(32)
    db.add(
        VerificationToken(
            user_id=user.id,
            purpose="password_reset",
            token_hash=hash_opaque_token(raw_token),
            expires_at=datetime.now(UTC) + timedelta(hours=2),
        )
    )
    await record_audit(
        db,
        clinic_id=None,
        actor_user_id=user.id,
        action="user.password_reset_requested",
        resource_type="user",
        resource_id=user.id,
    )
    await db.commit()
    return raw_token if get_settings().app_env in ("development", "test") else None


async def confirm_password_reset(db: AsyncSession, *, token: str, new_password: str) -> None:
    token_hash = hash_opaque_token(token)
    now = datetime.now(UTC)
    rec = (
        await db.execute(
            select(VerificationToken).where(
                VerificationToken.token_hash == token_hash,
                VerificationToken.purpose == "password_reset",
            )
        )
    ).scalar_one_or_none()
    if not rec or rec.used_at is not None or rec.expires_at <= now:
        raise AppError("INVALID_RESET_TOKEN", "Password reset token is invalid or expired.", status_code=400)

    user = (await db.execute(select(User).where(User.id == rec.user_id))).scalar_one()
    user.password_hash = hash_password(new_password)
    rec.used_at = now

    # Revoke all active sessions on password reset
    sessions = (
        (await db.execute(select(AuthSession).where(AuthSession.user_id == user.id, AuthSession.revoked_at.is_(None))))
        .scalars()
        .all()
    )
    for sess in sessions:
        sess.revoked_at = now

    await record_audit(
        db,
        clinic_id=None,
        actor_user_id=user.id,
        action="user.password_reset_completed",
        resource_type="user",
        resource_id=user.id,
    )
    await db.commit()


async def register_device_token(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
    platform: str,
    push_token: str,
    device_label: str | None = None,
) -> DeviceToken:
    existing = (await db.execute(select(DeviceToken).where(DeviceToken.push_token == push_token))).scalar_one_or_none()
    now = datetime.now(UTC)
    if existing:
        existing.user_id = user_id
        existing.platform = platform
        existing.device_label = device_label
        existing.last_seen_at = now
        existing.revoked_at = None
        await db.commit()
        return existing
    device = DeviceToken(
        user_id=user_id,
        platform=platform,
        push_token=push_token,
        device_label=device_label,
        last_seen_at=now,
    )
    db.add(device)
    await db.commit()
    return device
