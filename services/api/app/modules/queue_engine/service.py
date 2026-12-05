import uuid
from datetime import UTC, date, datetime
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError
from app.core.security import mask_phone
from app.modules.analytics.service import record_analytics_event
from app.modules.audit.idempotency import check_idempotency, store_idempotency_result
from app.modules.audit.service import record_audit
from app.modules.bookings.models import BookingRequest, Patient
from app.modules.clinics.models import Clinic, ClinicSetting
from app.modules.identity.models import User
from app.modules.notifications.outbox import enqueue_outbox_event, maybe_enqueue_whatsapp_notification
from app.modules.queue_engine.models import QueueEntry, QueueSession
from app.modules.queue_engine.schemas import QueueEntryOut, QueueSessionOut, QueueSnapshotOut
from app.modules.queue_engine.state_machine import (
    ACTIVE_SERVING_STATES,
    OrderableEntry,
    compute_people_ahead,
    format_token_label,
    validate_entry_transition,
)
from app.modules.realtime.publisher import realtime_hub


def clinic_local_today(clinic: Clinic) -> date:
    return datetime.now(ZoneInfo(clinic.timezone)).date()


async def _get_clinic_settings(db: AsyncSession, clinic_id: uuid.UUID) -> ClinicSetting:
    row = (await db.execute(select(ClinicSetting).where(ClinicSetting.clinic_id == clinic_id))).scalar_one_or_none()
    if row:
        return row
    row = ClinicSetting(clinic_id=clinic_id)
    db.add(row)
    await db.flush()
    return row


def _to_entry_out(entry: QueueEntry, patient: Patient, people_ahead: int) -> QueueEntryOut:
    return QueueEntryOut(
        id=entry.id,
        clinic_id=entry.clinic_id,
        queue_session_id=entry.queue_session_id,
        patient_id=entry.patient_id,
        patient_display_name=patient.display_name,
        patient_phone_masked=mask_phone(patient.phone_e164),
        has_phone=bool(patient.phone_e164),
        booking_request_id=entry.booking_request_id,
        token_number=entry.token_number,
        token_label=entry.token_label,
        source=entry.source,
        status=entry.status,
        priority=entry.priority,
        people_ahead=people_ahead,
        joined_at=entry.joined_at,
        called_at=entry.called_at,
        consultation_started_at=entry.consultation_started_at,
        completed_at=entry.completed_at,
        last_status_changed_at=entry.last_status_changed_at,
    )


async def build_queue_snapshot(db: AsyncSession, clinic: Clinic, session: QueueSession) -> QueueSnapshotOut:
    rows = (
        await db.execute(
            select(QueueEntry, Patient)
            .join(Patient, Patient.id == QueueEntry.patient_id)
            .where(QueueEntry.queue_session_id == session.id, QueueEntry.clinic_id == clinic.id)
            .order_by(QueueEntry.priority.desc(), QueueEntry.joined_at.asc(), QueueEntry.token_number.asc())
        )
    ).all()

    orderables = [
        OrderableEntry(
            id=e.id,
            status=e.status,
            priority=e.priority,
            joined_at=e.joined_at,
            token_number=e.token_number,
        )
        for e, _ in rows
    ]

    entries_out: list[QueueEntryOut] = []
    counts = {"waiting": 0, "called": 0, "in_consultation": 0, "completed": 0, "skipped": 0}
    current_entry: QueueEntryOut | None = None

    for e, p in rows:
        ahead = compute_people_ahead(orderables, e.id) if e.status == "waiting" else 0
        dto = _to_entry_out(e, p, ahead)
        entries_out.append(dto)
        if e.status in counts:
            counts[e.status] += 1
        if e.status == "in_consultation":
            current_entry = dto
        elif e.status == "called" and (current_entry is None or current_entry.status != "in_consultation"):
            current_entry = dto

    pending_count = (
        await db.execute(
            select(func.count(BookingRequest.id)).where(
                BookingRequest.clinic_id == clinic.id,
                BookingRequest.status == "pending",
            )
        )
    ).scalar_one()

    session_out = QueueSessionOut(
        id=session.id,
        clinic_id=session.clinic_id,
        service_date=session.service_date,
        session_sequence=session.session_sequence,
        status=session.status,
        next_token_number=session.next_token_number,
        queue_version=session.queue_version,
        opened_at=session.opened_at,
        closed_at=session.closed_at,
        waiting_count=counts["waiting"],
        called_count=counts["called"],
        in_consultation_count=counts["in_consultation"],
        completed_count=counts["completed"],
        skipped_count=counts["skipped"],
        pending_requests_count=int(pending_count),
        current_entry=current_entry,
    )
    return QueueSnapshotOut(session=session_out, entries=entries_out)


async def open_queue_session(
    db: AsyncSession,
    *,
    clinic: Clinic,
    actor: User,
    service_date: date | None = None,
) -> QueueSessionOut:
    existing_active = (
        await db.execute(
            select(QueueSession).where(
                QueueSession.clinic_id == clinic.id,
                QueueSession.status.in_(("open", "paused")),
            )
        )
    ).scalar_one_or_none()
    if existing_active:
        raise AppError(
            "ACTIVE_SESSION_EXISTS",
            "An active queue session is already open or paused for this clinic.",
            status_code=409,
            details={"session_id": str(existing_active.id)},
        )

    target_date = service_date or clinic_local_today(clinic)
    max_seq = (
        await db.execute(
            select(func.coalesce(func.max(QueueSession.session_sequence), 0)).where(
                QueueSession.clinic_id == clinic.id,
                QueueSession.service_date == target_date,
            )
        )
    ).scalar_one()

    now = datetime.now(UTC)
    session = QueueSession(
        clinic_id=clinic.id,
        service_date=target_date,
        session_sequence=int(max_seq) + 1,
        status="open",
        next_token_number=1,
        queue_version=1,
        opened_at=now,
        created_by_user_id=actor.id,
    )
    db.add(session)
    await db.flush()

    await record_audit(
        db,
        clinic_id=clinic.id,
        actor_user_id=actor.id,
        action="queue_session.opened",
        resource_type="queue_session",
        resource_id=session.id,
        after_data={"service_date": str(target_date), "sequence": session.session_sequence},
    )
    await enqueue_outbox_event(
        db,
        clinic_id=clinic.id,
        aggregate_type="queue_session",
        aggregate_id=session.id,
        event_type="queue_session.opened",
        payload={"session_id": str(session.id), "queue_version": session.queue_version},
    )
    await record_analytics_event(
        db,
        event_name="queue_session.opened",
        clinic_id=clinic.id,
        actor_user_id=actor.id,
        properties={"session_id": str(session.id), "local_service_date": str(target_date)},
    )
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise AppError(
            "ACTIVE_SESSION_EXISTS",
            "An active queue session is already open for this clinic.",
            status_code=409,
        ) from exc

    snap = await build_queue_snapshot(db, clinic, session)
    return snap.session


async def get_active_or_date_session(
    db: AsyncSession,
    *,
    clinic: Clinic,
    service_date: date | None = None,
) -> QueueSession | None:
    if service_date is None:
        active = (
            await db.execute(
                select(QueueSession).where(
                    QueueSession.clinic_id == clinic.id,
                    QueueSession.status.in_(("open", "paused")),
                )
            )
        ).scalar_one_or_none()
        if active:
            return active
        service_date = clinic_local_today(clinic)

    return (
        (
            await db.execute(
                select(QueueSession)
                .where(QueueSession.clinic_id == clinic.id, QueueSession.service_date == service_date)
                .order_by(QueueSession.session_sequence.desc())
            )
        )
        .scalars()
        .first()
    )


async def _lock_session(db: AsyncSession, clinic_id: uuid.UUID, session_id: uuid.UUID) -> QueueSession:
    session = (
        await db.execute(
            select(QueueSession)
            .where(QueueSession.id == session_id, QueueSession.clinic_id == clinic_id)
            .with_for_update()
        )
    ).scalar_one_or_none()
    if not session:
        raise AppError("QUEUE_SESSION_NOT_FOUND", "Queue session not found.", status_code=404)
    return session


async def pause_or_resume_session(
    db: AsyncSession,
    *,
    clinic: Clinic,
    session_id: uuid.UUID,
    actor: User,
    target_status: str,
) -> QueueSessionOut:
    session = await _lock_session(db, clinic.id, session_id)
    if target_status == "paused" and session.status != "open":
        raise AppError("INVALID_SESSION_STATE", "Only an open session can be paused.", status_code=409)
    if target_status == "open" and session.status != "paused":
        raise AppError("INVALID_SESSION_STATE", "Only a paused session can be resumed.", status_code=409)

    prev = session.status
    session.status = target_status
    session.queue_version += 1

    evt_type = "queue.paused" if target_status == "paused" else "queue.resumed"
    await record_audit(
        db,
        clinic_id=clinic.id,
        actor_user_id=actor.id,
        action=f"queue_session.{target_status}",
        resource_type="queue_session",
        resource_id=session.id,
        before_data={"status": prev},
        after_data={"status": target_status},
    )
    await enqueue_outbox_event(
        db,
        clinic_id=clinic.id,
        aggregate_type="queue_session",
        aggregate_id=session.id,
        event_type=evt_type,
        payload={"session_id": str(session.id), "status": target_status, "queue_version": session.queue_version},
    )
    await db.commit()

    await realtime_hub.publish_session_event(
        session.id,
        event=evt_type,
        queue_version=session.queue_version,
        data={"status": target_status},
    )
    snap = await build_queue_snapshot(db, clinic, session)
    return snap.session


async def close_queue_session(
    db: AsyncSession,
    *,
    clinic: Clinic,
    session_id: uuid.UUID,
    actor: User,
    force_close_unresolved: bool = False,
) -> QueueSessionOut:
    session = await _lock_session(db, clinic.id, session_id)
    if session.status in ("closed", "cancelled"):
        raise AppError("QUEUE_SESSION_CLOSED", "Queue session is already closed.", status_code=409)

    unresolved = (
        (
            await db.execute(
                select(QueueEntry).where(
                    QueueEntry.queue_session_id == session.id,
                    QueueEntry.status.in_(("waiting", "called", "in_consultation")),
                )
            )
        )
        .scalars()
        .all()
    )

    if unresolved and not force_close_unresolved:
        raise AppError(
            "UNRESOLVED_QUEUE_ENTRIES",
            f"There are {len(unresolved)} active entries still in the queue. Complete or force-close them.",
            status_code=409,
            details={"unresolved_count": len(unresolved)},
        )

    now = datetime.now(UTC)
    for entry in unresolved:
        if entry.status == "in_consultation":
            entry.status = "completed"
            entry.completed_at = now
        else:
            entry.status = "cancelled"
        entry.last_status_changed_at = now
        entry.status_changed_by_user_id = actor.id

    session.status = "closed"
    session.closed_at = now
    session.queue_version += 1

    await record_audit(
        db,
        clinic_id=clinic.id,
        actor_user_id=actor.id,
        action="queue_session.closed",
        resource_type="queue_session",
        resource_id=session.id,
        after_data={"unresolved_closed": len(unresolved)},
    )
    await enqueue_outbox_event(
        db,
        clinic_id=clinic.id,
        aggregate_type="queue_session",
        aggregate_id=session.id,
        event_type="queue.closed",
        payload={"session_id": str(session.id), "queue_version": session.queue_version},
    )
    await record_analytics_event(
        db,
        event_name="queue_session.closed",
        clinic_id=clinic.id,
        actor_user_id=actor.id,
        properties={"session_id": str(session.id)},
    )
    await db.commit()

    await realtime_hub.publish_session_event(
        session.id,
        event="queue.closed",
        queue_version=session.queue_version,
        data={"status": "closed"},
    )
    snap = await build_queue_snapshot(db, clinic, session)
    return snap.session


async def allocate_queue_entry_locked(
    db: AsyncSession,
    *,
    clinic: Clinic,
    session: QueueSession,
    patient: Patient,
    source: str,
    actor_user_id: uuid.UUID | None,
    booking_request_id: uuid.UUID | None = None,
) -> QueueEntry:
    """Must be called with `session` already locked FOR UPDATE."""
    if session.status != "open":
        raise AppError(
            "QUEUE_SESSION_NOT_OPEN",
            f"Queue session is currently '{session.status}' and cannot accept new entries.",
            status_code=409,
        )

    settings_row = await _get_clinic_settings(db, clinic.id)
    token_num = session.next_token_number
    token_label = format_token_label(token_num, settings_row.token_prefix)
    now = datetime.now(UTC)

    entry = QueueEntry(
        clinic_id=clinic.id,
        queue_session_id=session.id,
        patient_id=patient.id,
        booking_request_id=booking_request_id,
        token_number=token_num,
        token_label=token_label,
        source=source,
        status="waiting",
        priority=0,
        joined_at=now,
        last_status_changed_at=now,
        status_changed_by_user_id=actor_user_id,
    )
    db.add(entry)
    session.next_token_number += 1
    session.queue_version += 1
    await db.flush()
    return entry


async def add_walk_in(
    db: AsyncSession,
    *,
    clinic: Clinic,
    session_id: uuid.UUID,
    actor: User,
    display_name: str,
    phone_e164: str | None = None,
    whatsapp_consent: bool = False,
    idempotency_key: str | None = None,
) -> QueueEntryOut:
    req_payload = {
        "clinic_id": str(clinic.id),
        "session_id": str(session_id),
        "display_name": display_name.strip(),
        "phone_e164": phone_e164,
    }
    scope_key = f"walkin:{clinic.id}:{session_id}"
    cached = await check_idempotency(db, scope_key=scope_key, idempotency_key=idempotency_key, payload=req_payload)
    if cached:
        return QueueEntryOut.model_validate(cached[1])

    settings_row = await _get_clinic_settings(db, clinic.id)
    if not settings_row.allow_walk_ins:
        raise AppError("WALK_INS_DISABLED", "Walk-in intake is disabled for this clinic.", status_code=409)

    session = await _lock_session(db, clinic.id, session_id)
    clean_phone = phone_e164.strip() if phone_e164 and phone_e164.strip() else None

    patient = Patient(
        clinic_id=clinic.id,
        display_name=display_name.strip(),
        phone_e164=clean_phone,
        created_via="walk_in",
    )
    db.add(patient)
    await db.flush()

    if clean_phone and whatsapp_consent:
        from app.modules.bookings.models import PatientContactConsent

        db.add(
            PatientContactConsent(
                clinic_id=clinic.id,
                patient_id=patient.id,
                channel="whatsapp",
                purpose="service_update",
                status="granted",
                source="staff_entry",
                evidence={"notice_version": "v1"},
            )
        )

    entry = await allocate_queue_entry_locked(
        db,
        clinic=clinic,
        session=session,
        patient=patient,
        source="walk_in",
        actor_user_id=actor.id,
    )

    await record_audit(
        db,
        clinic_id=clinic.id,
        actor_user_id=actor.id,
        action="queue_entry.walk_in_created",
        resource_type="queue_entry",
        resource_id=entry.id,
        after_data={"token_number": entry.token_number, "has_phone": bool(clean_phone)},
    )
    await enqueue_outbox_event(
        db,
        clinic_id=clinic.id,
        aggregate_type="queue_entry",
        aggregate_id=entry.id,
        event_type="queue.entry.created",
        payload={"entry_id": str(entry.id), "token_label": entry.token_label, "queue_version": session.queue_version},
    )
    await record_analytics_event(
        db,
        event_name="queue_entry.created",
        clinic_id=clinic.id,
        actor_user_id=actor.id,
        properties={"session_id": str(session.id), "source": "walk_in", "phone_present": bool(clean_phone)},
    )

    snap = await build_queue_snapshot(db, clinic, session)
    created_dto = next(e for e in snap.entries if e.id == entry.id)

    await store_idempotency_result(
        db,
        scope_key=scope_key,
        idempotency_key=idempotency_key,
        payload=req_payload,
        status_code=201,
        response_body=created_dto.model_dump(mode="json"),
    )
    await db.commit()

    await realtime_hub.publish_session_event(
        session.id,
        event="queue.entry.created",
        queue_version=session.queue_version,
        data={"entry_id": str(entry.id), "token_label": entry.token_label},
    )
    return created_dto


async def transition_queue_entry(
    db: AsyncSession,
    *,
    clinic: Clinic,
    entry_id: uuid.UUID,
    actor: User,
    target_status: str,
    reason: str | None = None,
    idempotency_key: str | None = None,
) -> QueueEntryOut:
    req_payload = {"entry_id": str(entry_id), "target_status": target_status, "reason": reason}
    scope_key = f"entry_transition:{clinic.id}:{entry_id}:{target_status}"
    cached = await check_idempotency(db, scope_key=scope_key, idempotency_key=idempotency_key, payload=req_payload)
    if cached:
        return QueueEntryOut.model_validate(cached[1])

    entry_row = (
        await db.execute(select(QueueEntry).where(QueueEntry.id == entry_id, QueueEntry.clinic_id == clinic.id))
    ).scalar_one_or_none()
    if not entry_row:
        raise AppError("QUEUE_ENTRY_NOT_FOUND", "Queue entry not found.", status_code=404)

    session = await _lock_session(db, clinic.id, entry_row.queue_session_id)
    if session.status == "closed":
        raise AppError("QUEUE_SESSION_CLOSED", "Cannot modify entries in a closed session.", status_code=409)

    entry = (await db.execute(select(QueueEntry).where(QueueEntry.id == entry_id).with_for_update())).scalar_one()

    validate_entry_transition(entry.status, target_status)

    # Single-doctor active patient guard: do not allow two active serving entries simultaneously
    if target_status in ACTIVE_SERVING_STATES:
        other_active = (
            (
                await db.execute(
                    select(QueueEntry).where(
                        QueueEntry.queue_session_id == session.id,
                        QueueEntry.id != entry.id,
                        QueueEntry.status.in_(tuple(ACTIVE_SERVING_STATES)),
                    )
                )
            )
            .scalars()
            .first()
        )
        if other_active:
            raise AppError(
                "ACTIVE_PATIENT_EXISTS",
                (
                    f"Token {other_active.token_label} is currently "
                    f"{other_active.status.replace('_', ' ')}. Complete or skip them first."
                ),
                status_code=409,
            )

    prev_status = entry.status
    now = datetime.now(UTC)
    entry.status = target_status
    entry.last_status_changed_at = now
    entry.status_changed_by_user_id = actor.id
    if target_status == "called":
        entry.called_at = entry.called_at or now
    elif target_status == "in_consultation":
        entry.called_at = entry.called_at or now
        entry.consultation_started_at = entry.consultation_started_at or now
    elif target_status == "completed":
        entry.completed_at = now

    session.queue_version += 1

    patient = (await db.execute(select(Patient).where(Patient.id == entry.patient_id))).scalar_one()

    await record_audit(
        db,
        clinic_id=clinic.id,
        actor_user_id=actor.id,
        action=f"queue_entry.{target_status}",
        resource_type="queue_entry",
        resource_id=entry.id,
        before_data={"status": prev_status},
        after_data={"status": target_status, "reason": reason},
    )
    await enqueue_outbox_event(
        db,
        clinic_id=clinic.id,
        aggregate_type="queue_entry",
        aggregate_id=entry.id,
        event_type="queue.entry.updated",
        payload={
            "entry_id": str(entry.id),
            "status": target_status,
            "token_label": entry.token_label,
            "queue_version": session.queue_version,
        },
    )

    if target_status == "called":
        await maybe_enqueue_whatsapp_notification(
            db,
            clinic_id=clinic.id,
            patient=patient,
            queue_entry_id=entry.id,
            template_key="queue.patient_called",
            idempotency_key=f"wa:called:{entry.id}:{session.queue_version}",
        )
        await record_analytics_event(
            db,
            event_name="queue_entry.called",
            clinic_id=clinic.id,
            actor_user_id=actor.id,
            properties={"session_id": str(session.id), "source": entry.source},
        )
    elif target_status == "completed":
        await record_analytics_event(
            db,
            event_name="queue_entry.completed",
            clinic_id=clinic.id,
            actor_user_id=actor.id,
            properties={"session_id": str(session.id), "source": entry.source},
        )

    snap = await build_queue_snapshot(db, clinic, session)
    updated_dto = next(e for e in snap.entries if e.id == entry.id)

    await store_idempotency_result(
        db,
        scope_key=scope_key,
        idempotency_key=idempotency_key,
        payload=req_payload,
        status_code=200,
        response_body=updated_dto.model_dump(mode="json"),
    )
    await db.commit()

    await realtime_hub.publish_session_event(
        session.id,
        event="queue.entry.updated",
        queue_version=session.queue_version,
        data={"entry_id": str(entry.id), "status": target_status, "token_label": entry.token_label},
    )
    await realtime_hub.publish_track_event(
        entry.id,
        event="queue.position.changed",
        queue_version=session.queue_version,
        data={"status": target_status, "token_label": entry.token_label},
    )
    return updated_dto


async def call_next_patient(
    db: AsyncSession,
    *,
    clinic: Clinic,
    session_id: uuid.UUID,
    actor: User,
    idempotency_key: str | None = None,
) -> QueueSnapshotOut:
    req_payload = {"clinic_id": str(clinic.id), "session_id": str(session_id), "cmd": "next_patient"}
    scope_key = f"next_patient:{clinic.id}:{session_id}"
    cached = await check_idempotency(db, scope_key=scope_key, idempotency_key=idempotency_key, payload=req_payload)
    if cached:
        return QueueSnapshotOut.model_validate(cached[1])

    session = await _lock_session(db, clinic.id, session_id)
    if session.status != "open":
        raise AppError(
            "QUEUE_SESSION_NOT_OPEN", f"Cannot advance queue while session is '{session.status}'.", status_code=409
        )

    settings_row = await _get_clinic_settings(db, clinic.id)
    now = datetime.now(UTC)

    active_entries = (
        (
            await db.execute(
                select(QueueEntry)
                .where(
                    QueueEntry.queue_session_id == session.id,
                    QueueEntry.status.in_(tuple(ACTIVE_SERVING_STATES)),
                )
                .with_for_update()
            )
        )
        .scalars()
        .all()
    )

    next_waiting = (
        await db.execute(
            select(QueueEntry)
            .where(QueueEntry.queue_session_id == session.id, QueueEntry.status == "waiting")
            .order_by(QueueEntry.priority.desc(), QueueEntry.joined_at.asc(), QueueEntry.token_number.asc())
            .limit(1)
            .with_for_update()
        )
    ).scalar_one_or_none()

    if not active_entries and not next_waiting:
        raise AppError("NO_WAITING_PATIENTS", "No waiting patients in the queue.", status_code=409)

    for curr in active_entries:
        prev = curr.status
        curr.status = "completed"
        curr.completed_at = now
        curr.last_status_changed_at = now
        curr.status_changed_by_user_id = actor.id
        await record_audit(
            db,
            clinic_id=clinic.id,
            actor_user_id=actor.id,
            action="queue_entry.completed",
            resource_type="queue_entry",
            resource_id=curr.id,
            before_data={"status": prev},
            after_data={"status": "completed", "via": "next_patient"},
        )
        await record_analytics_event(
            db,
            event_name="queue_entry.completed",
            clinic_id=clinic.id,
            actor_user_id=actor.id,
            properties={"session_id": str(session.id), "source": curr.source},
        )

    if next_waiting:
        target = "in_consultation" if settings_row.auto_start_on_call else "called"
        next_waiting.status = target
        next_waiting.called_at = now
        if target == "in_consultation":
            next_waiting.consultation_started_at = now
        next_waiting.last_status_changed_at = now
        next_waiting.status_changed_by_user_id = actor.id

        patient = (await db.execute(select(Patient).where(Patient.id == next_waiting.patient_id))).scalar_one()
        await record_audit(
            db,
            clinic_id=clinic.id,
            actor_user_id=actor.id,
            action=f"queue_entry.{target}",
            resource_type="queue_entry",
            resource_id=next_waiting.id,
            before_data={"status": "waiting"},
            after_data={"status": target, "via": "next_patient"},
        )
        await maybe_enqueue_whatsapp_notification(
            db,
            clinic_id=clinic.id,
            patient=patient,
            queue_entry_id=next_waiting.id,
            template_key="queue.patient_called",
            idempotency_key=f"wa:called:{next_waiting.id}:{session.queue_version + 1}",
        )
        await record_analytics_event(
            db,
            event_name="queue_entry.called",
            clinic_id=clinic.id,
            actor_user_id=actor.id,
            properties={"session_id": str(session.id), "source": next_waiting.source},
        )

    session.queue_version += 1
    await enqueue_outbox_event(
        db,
        clinic_id=clinic.id,
        aggregate_type="queue_session",
        aggregate_id=session.id,
        event_type="queue.current.changed",
        payload={
            "session_id": str(session.id),
            "current_token": next_waiting.token_label if next_waiting else None,
            "queue_version": session.queue_version,
        },
    )

    snap = await build_queue_snapshot(db, clinic, session)
    await store_idempotency_result(
        db,
        scope_key=scope_key,
        idempotency_key=idempotency_key,
        payload=req_payload,
        status_code=200,
        response_body=snap.model_dump(mode="json"),
    )
    await db.commit()

    await realtime_hub.publish_session_event(
        session.id,
        event="queue.current.changed",
        queue_version=session.queue_version,
        data={"current_token": next_waiting.token_label if next_waiting else None},
    )
    for e in snap.entries:
        if e.status in ("waiting", "called", "in_consultation", "completed"):
            await realtime_hub.publish_track_event(
                e.id,
                event="queue.position.changed",
                queue_version=session.queue_version,
                data={"status": e.status, "people_ahead": e.people_ahead},
            )
    return snap
