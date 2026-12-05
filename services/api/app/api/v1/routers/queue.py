import uuid
from datetime import date

from fastapi import APIRouter, Depends, Header, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import ClinicAuthContext, require_clinic_permission
from app.core.exceptions import AppError
from app.core.responses import ok_response
from app.db.session import get_db_session
from app.modules.audit.models import AuditLog
from app.modules.bookings.models import Patient
from app.modules.queue_engine.models import QueueEntry, QueueSession
from app.modules.queue_engine.schemas import (
    AddWalkInRequest,
    CloseQueueSessionRequest,
    OpenQueueSessionRequest,
    QueueEntryActionRequest,
    RecallEntryRequest,
)
from app.modules.queue_engine.service import (
    add_walk_in,
    build_queue_snapshot,
    call_next_patient,
    close_queue_session,
    get_active_or_date_session,
    open_queue_session,
    pause_or_resume_session,
    transition_queue_entry,
)

router = APIRouter(tags=["Queue Engine & Walk-ins"])


@router.get("/clinics/{clinic_id}/queue-sessions")
async def get_queue_session(
    date_param: date | None = Query(default=None, alias="date"),
    ctx: ClinicAuthContext = Depends(require_clinic_permission("queue.read")),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    session = await get_active_or_date_session(db, clinic=ctx.clinic, service_date=date_param)
    if not session:
        return ok_response(None)
    snap = await build_queue_snapshot(db, ctx.clinic, session)
    return ok_response(snap.session.model_dump(mode="json"))


@router.post("/clinics/{clinic_id}/queue-sessions", status_code=201)
async def post_open_queue_session(
    payload: OpenQueueSessionRequest | None = None,
    ctx: ClinicAuthContext = Depends(require_clinic_permission("queue.session.manage")),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    session_out = await open_queue_session(
        db,
        clinic=ctx.clinic,
        actor=ctx.user,
        service_date=payload.service_date if payload else None,
    )
    return ok_response(session_out.model_dump(mode="json"))


@router.get("/clinics/{clinic_id}/queue-sessions/{session_id}")
async def get_session_details(
    session_id: uuid.UUID,
    ctx: ClinicAuthContext = Depends(require_clinic_permission("queue.read")),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    session = (
        await db.execute(
            select(QueueSession).where(QueueSession.id == session_id, QueueSession.clinic_id == ctx.clinic.id)
        )
    ).scalar_one_or_none()
    if not session:
        raise AppError("QUEUE_SESSION_NOT_FOUND", "Queue session not found.", status_code=404)
    snap = await build_queue_snapshot(db, ctx.clinic, session)
    return ok_response(snap.session.model_dump(mode="json"))


@router.get("/clinics/{clinic_id}/queue-sessions/{session_id}/entries")
async def get_session_entries(
    session_id: uuid.UUID,
    ctx: ClinicAuthContext = Depends(require_clinic_permission("queue.read")),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    session = (
        await db.execute(
            select(QueueSession).where(QueueSession.id == session_id, QueueSession.clinic_id == ctx.clinic.id)
        )
    ).scalar_one_or_none()
    if not session:
        raise AppError("QUEUE_SESSION_NOT_FOUND", "Queue session not found.", status_code=404)
    snap = await build_queue_snapshot(db, ctx.clinic, session)
    return ok_response(snap.model_dump(mode="json"))


@router.post("/clinics/{clinic_id}/queue-sessions/{session_id}/pause")
async def post_pause_session(
    session_id: uuid.UUID,
    ctx: ClinicAuthContext = Depends(require_clinic_permission("queue.session.manage")),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    out = await pause_or_resume_session(
        db, clinic=ctx.clinic, session_id=session_id, actor=ctx.user, target_status="paused"
    )
    return ok_response(out.model_dump(mode="json"))


@router.post("/clinics/{clinic_id}/queue-sessions/{session_id}/resume")
async def post_resume_session(
    session_id: uuid.UUID,
    ctx: ClinicAuthContext = Depends(require_clinic_permission("queue.session.manage")),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    out = await pause_or_resume_session(
        db, clinic=ctx.clinic, session_id=session_id, actor=ctx.user, target_status="open"
    )
    return ok_response(out.model_dump(mode="json"))


@router.post("/clinics/{clinic_id}/queue-sessions/{session_id}/close")
async def post_close_session(
    session_id: uuid.UUID,
    payload: CloseQueueSessionRequest | None = None,
    ctx: ClinicAuthContext = Depends(require_clinic_permission("queue.session.manage")),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    out = await close_queue_session(
        db,
        clinic=ctx.clinic,
        session_id=session_id,
        actor=ctx.user,
        force_close_unresolved=payload.force_close_unresolved if payload else False,
    )
    return ok_response(out.model_dump(mode="json"))


@router.post("/clinics/{clinic_id}/queue-sessions/{session_id}/walk-ins", status_code=201)
async def post_walk_in(
    session_id: uuid.UUID,
    payload: AddWalkInRequest,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    ctx: ClinicAuthContext = Depends(require_clinic_permission("queue.walkin.create")),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    entry = await add_walk_in(
        db,
        clinic=ctx.clinic,
        session_id=session_id,
        actor=ctx.user,
        display_name=payload.display_name,
        phone_e164=payload.phone_e164,
        whatsapp_consent=payload.whatsapp_consent,
        idempotency_key=idempotency_key,
    )
    return ok_response(entry.model_dump(mode="json"))


@router.post("/clinics/{clinic_id}/queue-sessions/{session_id}/next-patient")
async def post_next_patient(
    session_id: uuid.UUID,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    ctx: ClinicAuthContext = Depends(require_clinic_permission("queue.entry.call")),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    snap = await call_next_patient(
        db,
        clinic=ctx.clinic,
        session_id=session_id,
        actor=ctx.user,
        idempotency_key=idempotency_key,
    )
    return ok_response(snap.model_dump(mode="json"))


@router.post("/clinics/{clinic_id}/queue-entries/{entry_id}/call")
async def post_call_entry(
    entry_id: uuid.UUID,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    ctx: ClinicAuthContext = Depends(require_clinic_permission("queue.entry.call")),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    entry = await transition_queue_entry(
        db,
        clinic=ctx.clinic,
        entry_id=entry_id,
        actor=ctx.user,
        target_status="called",
        idempotency_key=idempotency_key,
    )
    return ok_response(entry.model_dump(mode="json"))


@router.post("/clinics/{clinic_id}/queue-entries/{entry_id}/start-consultation")
async def post_start_consultation(
    entry_id: uuid.UUID,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    ctx: ClinicAuthContext = Depends(require_clinic_permission("queue.entry.call")),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    entry = await transition_queue_entry(
        db,
        clinic=ctx.clinic,
        entry_id=entry_id,
        actor=ctx.user,
        target_status="in_consultation",
        idempotency_key=idempotency_key,
    )
    return ok_response(entry.model_dump(mode="json"))


@router.post("/clinics/{clinic_id}/queue-entries/{entry_id}/complete")
async def post_complete_entry(
    entry_id: uuid.UUID,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    ctx: ClinicAuthContext = Depends(require_clinic_permission("queue.entry.complete")),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    entry = await transition_queue_entry(
        db,
        clinic=ctx.clinic,
        entry_id=entry_id,
        actor=ctx.user,
        target_status="completed",
        idempotency_key=idempotency_key,
    )
    return ok_response(entry.model_dump(mode="json"))


@router.post("/clinics/{clinic_id}/queue-entries/{entry_id}/skip")
async def post_skip_entry(
    entry_id: uuid.UUID,
    payload: QueueEntryActionRequest | None = None,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    ctx: ClinicAuthContext = Depends(require_clinic_permission("queue.entry.update")),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    entry = await transition_queue_entry(
        db,
        clinic=ctx.clinic,
        entry_id=entry_id,
        actor=ctx.user,
        target_status="skipped",
        reason=payload.reason if payload else None,
        idempotency_key=idempotency_key,
    )
    return ok_response(entry.model_dump(mode="json"))


@router.post("/clinics/{clinic_id}/queue-entries/{entry_id}/recall")
async def post_recall_entry(
    entry_id: uuid.UUID,
    payload: RecallEntryRequest | None = None,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    ctx: ClinicAuthContext = Depends(require_clinic_permission("queue.entry.call")),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    entry = await transition_queue_entry(
        db,
        clinic=ctx.clinic,
        entry_id=entry_id,
        actor=ctx.user,
        target_status=payload.target_status if payload else "waiting",
        idempotency_key=idempotency_key,
    )
    return ok_response(entry.model_dump(mode="json"))


@router.post("/clinics/{clinic_id}/queue-entries/{entry_id}/no-show")
async def post_no_show_entry(
    entry_id: uuid.UUID,
    payload: QueueEntryActionRequest | None = None,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    ctx: ClinicAuthContext = Depends(require_clinic_permission("queue.entry.update")),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    entry = await transition_queue_entry(
        db,
        clinic=ctx.clinic,
        entry_id=entry_id,
        actor=ctx.user,
        target_status="no_show",
        reason=payload.reason if payload else None,
        idempotency_key=idempotency_key,
    )
    return ok_response(entry.model_dump(mode="json"))


@router.post("/clinics/{clinic_id}/queue-entries/{entry_id}/cancel")
async def post_cancel_entry(
    entry_id: uuid.UUID,
    payload: QueueEntryActionRequest | None = None,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    ctx: ClinicAuthContext = Depends(require_clinic_permission("queue.entry.update")),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    entry = await transition_queue_entry(
        db,
        clinic=ctx.clinic,
        entry_id=entry_id,
        actor=ctx.user,
        target_status="cancelled",
        reason=payload.reason if payload else None,
        idempotency_key=idempotency_key,
    )
    return ok_response(entry.model_dump(mode="json"))


@router.get("/clinics/{clinic_id}/history")
async def get_clinic_operational_history(
    limit: int = Query(default=50, ge=1, le=200),
    ctx: ClinicAuthContext = Depends(require_clinic_permission("queue.read")),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    rows = (
        await db.execute(
            select(QueueEntry, Patient, QueueSession)
            .join(Patient, Patient.id == QueueEntry.patient_id)
            .join(QueueSession, QueueSession.id == QueueEntry.queue_session_id)
            .where(QueueEntry.clinic_id == ctx.clinic.id)
            .order_by(QueueEntry.created_at.desc())
            .limit(limit)
        )
    ).all()
    return ok_response(
        [
            {
                "entry_id": str(e.id),
                "service_date": str(s.service_date),
                "token_label": e.token_label,
                "patient_display_name": p.display_name,
                "source": e.source,
                "status": e.status,
                "joined_at": e.joined_at.isoformat(),
                "completed_at": e.completed_at.isoformat() if e.completed_at else None,
            }
            for e, p, s in rows
        ]
    )


@router.get("/clinics/{clinic_id}/audit-logs")
async def get_clinic_audit_logs(
    limit: int = Query(default=50, ge=1, le=200),
    ctx: ClinicAuthContext = Depends(require_clinic_permission("audit.read")),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    logs = (
        (
            await db.execute(
                select(AuditLog)
                .where(AuditLog.clinic_id == ctx.clinic.id)
                .order_by(AuditLog.created_at.desc())
                .limit(limit)
            )
        )
        .scalars()
        .all()
    )
    return ok_response(
        [
            {
                "id": str(log.id),
                "action": log.action,
                "actor_type": log.actor_type,
                "resource_type": log.resource_type,
                "resource_id": str(log.resource_id),
                "before_data": log.before_data,
                "after_data": log.after_data,
                "created_at": log.created_at.isoformat(),
            }
            for log in logs
        ]
    )
