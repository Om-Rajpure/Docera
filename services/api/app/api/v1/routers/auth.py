import uuid

from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, rate_limit_or_raise
from app.core.config import get_settings
from app.core.exceptions import AppError
from app.core.responses import ok_response
from app.db.session import get_db_session
from app.modules.identity.models import DeviceToken, User
from app.modules.identity.schemas import (
    AuthTokenResponse,
    LoginRequest,
    PasswordResetConfirmRequest,
    PasswordResetRequest,
    RefreshRequest,
    RegisterDeviceRequest,
    RegisterRequest,
)
from app.modules.identity.service import (
    build_user_profile,
    confirm_password_reset,
    login_user,
    logout_session,
    register_device_token,
    register_user,
    request_password_reset,
    rotate_refresh_session,
)

router = APIRouter(tags=["Identity & Auth"])


def _set_auth_cookies(response: Response, access_token: str, refresh_token: str, csrf_token: str) -> None:
    settings = get_settings()
    common = {
        "secure": settings.cookie_secure,
        "samesite": settings.cookie_samesite,
        "path": "/",
    }
    response.set_cookie(
        "docera_access",
        access_token,
        httponly=True,
        max_age=settings.access_token_expire_minutes * 60,
        **common,
    )
    response.set_cookie(
        "docera_refresh",
        refresh_token,
        httponly=True,
        max_age=settings.refresh_token_expire_days * 86400,
        **common,
    )
    response.set_cookie(
        "docera_csrf",
        csrf_token,
        httponly=False,
        max_age=settings.refresh_token_expire_days * 86400,
        **common,
    )


def _clear_auth_cookies(response: Response) -> None:
    for name in ("docera_access", "docera_refresh", "docera_csrf"):
        response.delete_cookie(name, path="/")


@router.post("/auth/register", status_code=201)
async def register(
    payload: RegisterRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    client_ip = request.client.host if request.client else "unknown"
    await rate_limit_or_raise(f"rl:register:{client_ip}", limit=15, window_seconds=300)

    profile, access, refresh, csrf, expires_in = await register_user(
        db,
        full_name=payload.full_name,
        email=payload.email,
        password=payload.password,
        phone_e164=payload.phone_e164,
        user_agent=request.headers.get("User-Agent"),
        ip_address=client_ip,
    )
    _set_auth_cookies(response, access, refresh, csrf)
    return ok_response(
        AuthTokenResponse(
            access_token=access,
            refresh_token=refresh,
            expires_in=expires_in,
            user=profile,
        ).model_dump(mode="json")
    )


@router.post("/auth/login")
async def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    client_ip = request.client.host if request.client else "unknown"
    await rate_limit_or_raise(f"rl:login:{client_ip}", limit=25, window_seconds=300)

    profile, access, refresh, csrf, expires_in = await login_user(
        db,
        email=payload.email,
        password=payload.password,
        user_agent=request.headers.get("User-Agent"),
        ip_address=client_ip,
    )
    _set_auth_cookies(response, access, refresh, csrf)
    return ok_response(
        AuthTokenResponse(
            access_token=access,
            refresh_token=refresh,
            expires_in=expires_in,
            user=profile,
        ).model_dump(mode="json")
    )


@router.post("/auth/refresh")
async def refresh(
    payload: RefreshRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    raw_refresh = payload.refresh_token or request.cookies.get("docera_refresh")
    if not raw_refresh:
        raise AppError("REFRESH_TOKEN_MISSING", "Refresh token is required.", status_code=401)
    client_ip = request.client.host if request.client else None
    profile, access, new_refresh, csrf, expires_in = await rotate_refresh_session(
        db,
        refresh_token=raw_refresh,
        user_agent=request.headers.get("User-Agent"),
        ip_address=client_ip,
    )
    _set_auth_cookies(response, access, new_refresh, csrf)
    return ok_response(
        AuthTokenResponse(
            access_token=access,
            refresh_token=new_refresh,
            expires_in=expires_in,
            user=profile,
        ).model_dump(mode="json")
    )


@router.post("/auth/logout")
async def logout(
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    refresh_cookie = request.cookies.get("docera_refresh")
    session_id = getattr(request.state, "auth_session_id", None)
    await logout_session(db, session_id=session_id, refresh_token=refresh_cookie)
    _clear_auth_cookies(response)
    return ok_response({"logged_out": True})


@router.post("/auth/password-reset/request")
async def password_reset_request(
    payload: PasswordResetRequest,
    request: Request,
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    client_ip = request.client.host if request.client else "unknown"
    await rate_limit_or_raise(f"rl:pwreset:{client_ip}", limit=10, window_seconds=300)
    dev_token = await request_password_reset(db, email=payload.email)
    resp: dict = {"message": "If an account exists for that email, reset instructions have been issued."}
    if dev_token is not None:
        resp["dev_reset_token"] = dev_token
    return ok_response(resp)


@router.post("/auth/password-reset/confirm")
async def password_reset_confirm(
    payload: PasswordResetConfirmRequest,
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    await confirm_password_reset(db, token=payload.token, new_password=payload.new_password)
    return ok_response({"reset": True})


@router.get("/me")
async def get_me(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    profile = await build_user_profile(db, user)
    return ok_response(profile.model_dump(mode="json"))


@router.post("/me/devices", status_code=201)
async def register_device(
    payload: RegisterDeviceRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    device = await register_device_token(
        db,
        user_id=user.id,
        platform=payload.platform,
        push_token=payload.push_token,
        device_label=payload.device_label,
    )
    return ok_response({"id": str(device.id), "platform": device.platform})


@router.delete("/me/devices/{device_id}")
async def delete_device(
    device_id: uuid.UUID,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    device = (
        await db.execute(select(DeviceToken).where(DeviceToken.id == device_id, DeviceToken.user_id == user.id))
    ).scalar_one_or_none()
    if not device:
        raise AppError("DEVICE_NOT_FOUND", "Device token not found.", status_code=404)
    from datetime import UTC, datetime

    device.revoked_at = datetime.now(UTC)
    await db.commit()
    return ok_response({"revoked": True})
