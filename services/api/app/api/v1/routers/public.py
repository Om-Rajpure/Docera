from fastapi import APIRouter, Depends, Header, Request, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import rate_limit_or_raise
from app.api.v1.routers.auth import _set_auth_cookies
from app.core.responses import ok_response
from app.db.session import get_db_session
from app.modules.bookings.schemas import PublicBookingCreateRequest
from app.modules.bookings.service import (
    cancel_by_tracking_token,
    cancel_public_booking_by_token,
    get_public_booking_status,
    get_public_clinic_page,
    get_public_tracking_snapshot,
    submit_public_booking_request,
)
from app.modules.clinics.schemas import ActivateInvitationRequest
from app.modules.clinics.service import (
    activate_staff_invitation,
    get_public_invitation_preview,
)

router = APIRouter(prefix="/public", tags=["Public Patient Access"])


@router.get("/clinics/{slug}")
async def public_clinic_details(
    slug: str,
    request: Request,
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    client_ip = request.client.host if request.client else "unknown"
    await rate_limit_or_raise(f"rl:pub_clinic:{client_ip}", limit=120, window_seconds=60)
    data = await get_public_clinic_page(db, slug)
    return ok_response(data)


@router.post("/clinics/{slug}/booking-requests", status_code=201)
async def public_submit_booking(
    slug: str,
    payload: PublicBookingCreateRequest,
    request: Request,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    client_ip = request.client.host if request.client else "unknown"
    await rate_limit_or_raise(f"rl:pub_book:{client_ip}:{slug.lower()}", limit=20, window_seconds=300)
    data = await submit_public_booking_request(
        db,
        slug=slug,
        payload=payload,
        idempotency_key=idempotency_key,
    )
    return ok_response(data)


@router.get("/booking-status/{request_token}")
async def public_booking_status(
    request_token: str,
    request: Request,
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    client_ip = request.client.host if request.client else "unknown"
    await rate_limit_or_raise(f"rl:pub_bstat:{client_ip}", limit=60, window_seconds=60)
    data = await get_public_booking_status(db, request_token)
    return ok_response(data)


@router.post("/booking-status/{request_token}/cancel")
async def public_booking_cancel(
    request_token: str,
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    data = await cancel_public_booking_by_token(db, request_token)
    return ok_response(data)


@router.get("/track/{tracking_token}")
async def public_track_token(
    tracking_token: str,
    request: Request,
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    client_ip = request.client.host if request.client else "unknown"
    await rate_limit_or_raise(f"rl:pub_track:{client_ip}", limit=90, window_seconds=60)
    data = await get_public_tracking_snapshot(db, tracking_token)
    return ok_response(data)


@router.post("/track/{tracking_token}/cancel")
async def public_cancel_entry(
    tracking_token: str,
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    data = await cancel_by_tracking_token(db, tracking_token)
    return ok_response(data)


@router.get("/invitations/{raw_token}")
async def public_invitation_preview(
    raw_token: str,
    request: Request,
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    client_ip = request.client.host if request.client else "unknown"
    await rate_limit_or_raise(f"rl:pub_inv:{client_ip}", limit=60, window_seconds=60)
    data = await get_public_invitation_preview(db, raw_token)
    return ok_response(data)


@router.post("/invitations/{raw_token}/activate")
async def public_invitation_activate(
    raw_token: str,
    payload: ActivateInvitationRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    client_ip = request.client.host if request.client else "unknown"
    await rate_limit_or_raise(f"rl:pub_inv_act:{client_ip}", limit=20, window_seconds=300)
    result, access, refresh, csrf = await activate_staff_invitation(
        db,
        raw_token=raw_token,
        full_name=payload.full_name,
        password=payload.password,
        phone_e164=payload.phone_e164,
        user_agent=request.headers.get("User-Agent"),
        ip_address=client_ip,
    )
    _set_auth_cookies(response, access, refresh, csrf)
    return ok_response(result)
