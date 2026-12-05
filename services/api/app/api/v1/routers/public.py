from fastapi import APIRouter, Depends, Header, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import rate_limit_or_raise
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
