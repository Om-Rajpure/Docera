import uuid

from fastapi import APIRouter, Depends, Header, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import ClinicAuthContext, require_clinic_permission
from app.core.responses import ok_response
from app.db.session import get_db_session
from app.modules.bookings.models import BookingRequest
from app.modules.bookings.schemas import AcceptBookingRequest, RejectBookingRequest
from app.modules.bookings.service import (
    accept_booking_request,
    list_clinic_booking_requests,
    reject_booking_request,
)
from app.modules.queue_engine.models import QueueEntry, QueueSession

router = APIRouter(tags=["Booking Requests & Analytics"])


@router.get("/clinics/{clinic_id}/booking-requests")
async def get_booking_requests(
    status: str | None = Query(default=None),
    ctx: ClinicAuthContext = Depends(require_clinic_permission("booking.read")),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    items = await list_clinic_booking_requests(db, clinic=ctx.clinic, status_filter=status)
    return ok_response([i.model_dump(mode="json") for i in items])


@router.post("/clinics/{clinic_id}/booking-requests/{request_id}/accept")
async def post_accept_booking(
    request_id: uuid.UUID,
    payload: AcceptBookingRequest | None = None,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    ctx: ClinicAuthContext = Depends(require_clinic_permission("booking.review")),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    result = await accept_booking_request(
        db,
        clinic=ctx.clinic,
        request_id=request_id,
        actor=ctx.user,
        queue_session_id=payload.queue_session_id if payload else None,
        idempotency_key=idempotency_key,
    )
    return ok_response(result)


@router.post("/clinics/{clinic_id}/booking-requests/{request_id}/reject")
async def post_reject_booking(
    request_id: uuid.UUID,
    payload: RejectBookingRequest | None = None,
    ctx: ClinicAuthContext = Depends(require_clinic_permission("booking.review")),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    result = await reject_booking_request(
        db,
        clinic=ctx.clinic,
        request_id=request_id,
        actor=ctx.user,
        reason=payload.reason if payload else None,
    )
    return ok_response(result)


@router.get("/clinics/{clinic_id}/analytics")
async def get_clinic_analytics(
    ctx: ClinicAuthContext = Depends(require_clinic_permission("analytics.read")),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    total_sessions = (
        await db.execute(select(func.count(QueueSession.id)).where(QueueSession.clinic_id == ctx.clinic.id))
    ).scalar_one()

    source_rows = (
        await db.execute(
            select(QueueEntry.source, func.count(QueueEntry.id))
            .where(QueueEntry.clinic_id == ctx.clinic.id)
            .group_by(QueueEntry.source)
        )
    ).all()
    status_rows = (
        await db.execute(
            select(QueueEntry.status, func.count(QueueEntry.id))
            .where(QueueEntry.clinic_id == ctx.clinic.id)
            .group_by(QueueEntry.status)
        )
    ).all()
    booking_rows = (
        await db.execute(
            select(BookingRequest.status, func.count(BookingRequest.id))
            .where(BookingRequest.clinic_id == ctx.clinic.id)
            .group_by(BookingRequest.status)
        )
    ).all()

    return ok_response(
        {
            "total_sessions": int(total_sessions),
            "entries_by_source": {src: int(cnt) for src, cnt in source_rows},
            "entries_by_status": {st: int(cnt) for st, cnt in status_rows},
            "bookings_by_status": {st: int(cnt) for st, cnt in booking_rows},
        }
    )
