import uuid
from dataclasses import dataclass

from fastapi import Depends, Header, Path, Request
from jwt import InvalidTokenError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError
from app.core.redis_client import get_redis
from app.core.security import decode_access_token
from app.db.session import get_db_session
from app.modules.clinics.models import Clinic, ClinicMembership
from app.modules.identity.models import AuthSession, PlatformAdminMembership, User
from app.modules.identity.permissions import has_permission, resolve_permissions


@dataclass
class ClinicAuthContext:
    user: User
    clinic: Clinic
    membership: ClinicMembership
    permissions: list[str]


async def rate_limit_or_raise(key: str, *, limit: int, window_seconds: int) -> None:
    try:
        redis = get_redis()
        count = await redis.incr(key)
        if count == 1:
            await redis.expire(key, window_seconds)
        if count > limit:
            ttl = await redis.ttl(key)
            raise AppError(
                "RATE_LIMITED",
                "Too many requests. Please try again shortly.",
                status_code=429,
                details={"retry_after_seconds": max(1, ttl)},
            )
    except AppError:
        raise
    except Exception:
        # Fail open only if Redis is transiently unreachable, never blocking core clinical ops
        return


async def get_current_user(
    request: Request,
    authorization: str | None = Header(default=None),
    db: AsyncSession = Depends(get_db_session),
) -> User:
    token: str | None = None
    used_cookie = False

    if authorization and authorization.lower().startswith("bearer "):
        token = authorization[7:].strip()
    elif request.cookies.get("docera_access"):
        token = request.cookies.get("docera_access")
        used_cookie = True

    if not token:
        raise AppError("UNAUTHENTICATED", "Authentication is required.", status_code=401)

    if used_cookie and request.method in ("POST", "PUT", "PATCH", "DELETE"):
        csrf_cookie = request.cookies.get("docera_csrf")
        csrf_header = request.headers.get("X-CSRF-Token")
        if csrf_cookie and csrf_header != csrf_cookie:
            raise AppError("CSRF_INVALID", "Invalid or missing CSRF token.", status_code=403)

    try:
        claims = decode_access_token(token)
    except InvalidTokenError as exc:
        raise AppError("INVALID_TOKEN", "Invalid or expired access token.", status_code=401) from exc

    user_id_raw = claims.get("sub")
    session_id_raw = claims.get("sid")
    if not user_id_raw or not session_id_raw:
        raise AppError("INVALID_TOKEN", "Malformed access token.", status_code=401)

    try:
        user_id = uuid.UUID(user_id_raw)
        session_id = uuid.UUID(session_id_raw)
    except ValueError as exc:
        raise AppError("INVALID_TOKEN", "Malformed token identifiers.", status_code=401) from exc

    session = (await db.execute(select(AuthSession).where(AuthSession.id == session_id))).scalar_one_or_none()
    if not session or session.revoked_at is not None:
        raise AppError("SESSION_REVOKED", "Session has been revoked.", status_code=401)

    user = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if not user or user.status != "active":
        raise AppError("ACCOUNT_INACTIVE", "Account is inactive or suspended.", status_code=401)

    request.state.auth_session_id = session.id
    return user


def require_clinic_permission(permission: str):
    async def _dependency(
        clinic_id: uuid.UUID = Path(...),
        user: User = Depends(get_current_user),
        db: AsyncSession = Depends(get_db_session),
    ) -> ClinicAuthContext:
        clinic = (
            await db.execute(select(Clinic).where(Clinic.id == clinic_id, Clinic.status != "archived"))
        ).scalar_one_or_none()
        if not clinic:
            raise AppError("CLINIC_NOT_FOUND", "Clinic not found.", status_code=404)

        membership = (
            await db.execute(
                select(ClinicMembership).where(
                    ClinicMembership.clinic_id == clinic_id,
                    ClinicMembership.user_id == user.id,
                    ClinicMembership.status == "active",
                )
            )
        ).scalar_one_or_none()
        if not membership:
            raise AppError("FORBIDDEN", "You do not have access to this clinic.", status_code=403)

        if clinic.status == "suspended" and permission != "clinic.profile.read":
            raise AppError(
                "CLINIC_SUSPENDED",
                "This clinic is currently suspended. Contact OS7 support.",
                status_code=403,
            )

        if not has_permission(membership.role, membership.permission_overrides, permission):
            raise AppError(
                "PERMISSION_DENIED",
                f"Missing required permission: {permission}",
                status_code=403,
            )

        return ClinicAuthContext(
            user=user,
            clinic=clinic,
            membership=membership,
            permissions=resolve_permissions(membership.role, membership.permission_overrides),
        )

    return _dependency


def require_platform_admin(allowed_roles: tuple[str, ...] | None = None):
    async def _dependency(
        user: User = Depends(get_current_user),
        db: AsyncSession = Depends(get_db_session),
    ) -> tuple[User, PlatformAdminMembership]:
        admin = (
            await db.execute(
                select(PlatformAdminMembership).where(
                    PlatformAdminMembership.user_id == user.id,
                    PlatformAdminMembership.status == "active",
                )
            )
        ).scalar_one_or_none()
        if not admin:
            raise AppError("ADMIN_FORBIDDEN", "Platform administrator access required.", status_code=403)
        if allowed_roles and admin.platform_role not in allowed_roles:
            raise AppError("ADMIN_ROLE_FORBIDDEN", "Insufficient platform administrator role.", status_code=403)
        return user, admin

    return _dependency
