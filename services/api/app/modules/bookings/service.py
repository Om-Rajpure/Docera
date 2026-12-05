import re
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.exceptions import AppError
from app.core.security import generate_opaque_token, hash_opaque_token, mask_phone
from app.modules.analytics.service import record_analytics_event
from app.modules.audit.idempotency import check_idempotency, store_idempotency_result
from app.modules.audit.service import record_audit
from app.modules.bookings.models import BookingRequest, Patient, PatientContactConsent
from app.modules.bookings.schemas import BookingRequestStaffOut, PublicBookingCreateRequest
from app.modules.clinics.models import Clinic, ClinicOperatingHour, ClinicSetting
from app.modules.identity.models import User
from app.modules.notifications.outbox import enqueue_outbox_event, maybe_enqueue_whatsapp_notification
from app.modules.patient_access.models import PatientTrackingToken
from app.modules.queue_engine.models import QueueEntry, QueueSession
from app.modules.queue_engine.service import (
    allocate_queue_entry_locked,
    build_queue_snapshot,
    clinic_local_today,
    get_active_or_date_session,
)
from app.modules.queue_engine.state_machine import OrderableEntry, compute_people_ahead
from app.modules.realtime.publisher import realtime_hub

_E164_RE = re.compile(r"^\+[1-9]\d{7,14}$")


def _normalize_phone_e164(raw: str) -> str:
    cleaned = re.sub(r"[\s\-()]+", "", raw.strip())
    if not cleaned.startswith("+") and len(cleaned) == 10 and cleaned.isdigit():
        cleaned = f"+91{cleaned}"
    if not _E164_RE.match(cleaned):
        raise AppError(
            "INVALID_PHONE",
            "Please provide a valid mobile number with country code (for example +919876543210).",
            status_code=422,
        )
    return cleaned


async def get_public_clinic_page(db: AsyncSession, slug: str) -> dict:
    clinic = (await db.execute(select(Clinic).where(Clinic.slug == slug.lower()))).scalar_one_or_none()
    if not clinic or clinic.status in ("draft", "suspended", "archived"):
        raise AppError("CLINIC_NOT_FOUND", "Clinic page not found.", status_code=404)

    settings_row = (
        await db.execute(select(ClinicSetting).where(ClinicSetting.clinic_id == clinic.id))
    ).scalar_one_or_none()
    hours_rows = (
        (
            await db.execute(
                select(ClinicOperatingHour)
                .where(ClinicOperatingHour.clinic_id == clinic.id)
                .order_by(ClinicOperatingHour.weekday.asc())
            )
        )
        .scalars()
        .all()
    )

    session = await get_active_or_date_session(db, clinic=clinic)
    currently_called_token: str | None = None
    waiting_count = 0
    queue_status = session.status if session else "closed"

    if session and session.status in ("open", "paused"):
        snap = await build_queue_snapshot(db, clinic, session)
        waiting_count = snap.session.waiting_count
        currently_called_token = snap.session.current_entry.token_label if snap.session.current_entry else None

    address_parts = [p for p in [clinic.address_line, clinic.locality, clinic.city, clinic.state] if p]
    return {
        "clinic_id": str(clinic.id),
        "name": clinic.name,
        "slug": clinic.slug,
        "specialty": clinic.specialty,
        "address": ", ".join(address_parts) if address_parts else None,
        "public_phone": clinic.public_phone,
        "public_instructions": clinic.public_instructions,
        "timezone": clinic.timezone,
        "clinic_status": clinic.status,
        "queue_status": queue_status,
        "accepting_bookings": clinic.status == "published" and queue_status == "open",
        "require_booking_approval": settings_row.require_booking_approval if settings_row else True,
        "currently_called_token": currently_called_token,
        "waiting_count": waiting_count,
        "operating_hours": [
            {
                "weekday": h.weekday,
                "opens_at": h.opens_at.strftime("%H:%M") if h.opens_at else None,
                "closes_at": h.closes_at.strftime("%H:%M") if h.closes_at else None,
                "is_closed": h.is_closed,
            }
            for h in hours_rows
        ],
    }


async def submit_public_booking_request(
    db: AsyncSession,
    *,
    slug: str,
    payload: PublicBookingCreateRequest,
    idempotency_key: str | None = None,
) -> dict:
    clinic = (await db.execute(select(Clinic).where(Clinic.slug == slug.lower()))).scalar_one_or_none()
    if not clinic or clinic.status in ("draft", "suspended", "archived"):
        raise AppError("CLINIC_NOT_FOUND", "Clinic not found.", status_code=404)
    if clinic.status == "paused":
        raise AppError(
            "CLINIC_BOOKINGS_PAUSED",
            "This clinic has temporarily paused online booking requests.",
            status_code=409,
        )

    phone_e164 = _normalize_phone_e164(payload.patient.phone_e164)
    req_data = {
        "slug": slug.lower(),
        "name": payload.patient.display_name.strip(),
        "phone": phone_e164,
        "source": payload.source,
    }
    scope_key = f"public_booking:{clinic.id}"
    cached = await check_idempotency(db, scope_key=scope_key, idempotency_key=idempotency_key, payload=req_data)
    if cached:
        return cached[1]

    session = await get_active_or_date_session(db, clinic=clinic)
    if not session or session.status != "open":
        raise AppError(
            "QUEUE_SESSION_CLOSED",
            "This clinic's queue is not open for requests right now.",
            status_code=409,
        )

    settings_row = (
        await db.execute(select(ClinicSetting).where(ClinicSetting.clinic_id == clinic.id))
    ).scalar_one_or_none()

    patient = Patient(
        clinic_id=clinic.id,
        display_name=payload.patient.display_name.strip(),
        phone_e164=phone_e164,
        created_via="qr" if payload.source == "qr" else "online",
    )
    db.add(patient)
    await db.flush()

    db.add(
        PatientContactConsent(
            clinic_id=clinic.id,
            patient_id=patient.id,
            channel=payload.contact_consent.channel,
            purpose=payload.contact_consent.purpose,
            status=payload.contact_consent.status,
            source="booking_form",
            evidence={"notice_version": payload.contact_consent.notice_version},
        )
    )

    request_token = generate_opaque_token(32)
    target_date = payload.requested_for_date or clinic_local_today(clinic)
    booking = BookingRequest(
        clinic_id=clinic.id,
        patient_id=patient.id,
        requested_for_date=target_date,
        source=payload.source,
        status="pending",
        request_token_hash=hash_opaque_token(request_token),
    )
    db.add(booking)
    await db.flush()

    auto_confirm = bool(settings_row and not settings_row.require_booking_approval)
    tracking_token: str | None = None
    token_label: str | None = None

    if auto_confirm:
        locked_session = (
            await db.execute(select(QueueSession).where(QueueSession.id == session.id).with_for_update())
        ).scalar_one()
        entry = await allocate_queue_entry_locked(
            db,
            clinic=clinic,
            session=locked_session,
            patient=patient,
            source="qr" if payload.source == "qr" else "online",
            actor_user_id=None,
            booking_request_id=booking.id,
        )
        booking.status = "accepted"
        booking.reviewed_at = datetime.now(UTC)
        booking.queue_entry_id = entry.id
        tracking_token = generate_opaque_token(32)
        db.add(
            PatientTrackingToken(
                queue_entry_id=entry.id,
                token_hash=hash_opaque_token(tracking_token),
                expires_at=datetime.now(UTC) + timedelta(hours=24),
            )
        )
        token_label = entry.token_label
        await maybe_enqueue_whatsapp_notification(
            db,
            clinic_id=clinic.id,
            patient=patient,
            queue_entry_id=entry.id,
            template_key="booking.accepted",
            idempotency_key=f"wa:accepted:{entry.id}",
        )

    await record_audit(
        db,
        clinic_id=clinic.id,
        actor_user_id=None,
        actor_type="patient",
        action="booking_request.submitted",
        resource_type="booking_request",
        resource_id=booking.id,
        after_data={"source": booking.source, "status": booking.status},
    )
    await enqueue_outbox_event(
        db,
        clinic_id=clinic.id,
        aggregate_type="booking_request",
        aggregate_id=booking.id,
        event_type="booking.requested",
        payload={"booking_request_id": str(booking.id), "source": booking.source},
    )
    await record_analytics_event(
        db,
        event_name="booking_request.submitted",
        clinic_id=clinic.id,
        properties={"booking_id": str(booking.id), "source": booking.source},
    )

    resp_body = {
        "booking_request_id": str(booking.id),
        "status": booking.status,
        "request_status_token": request_token,
        "tracking_token": tracking_token,
        "token_label": token_label,
        "message": (
            "Your token is confirmed."
            if auto_confirm
            else "Your request has been sent. Waiting for clinic confirmation."
        ),
    }
    await store_idempotency_result(
        db,
        scope_key=scope_key,
        idempotency_key=idempotency_key,
        payload=req_data,
        status_code=201,
        response_body=resp_body,
    )
    await db.commit()

    await realtime_hub.publish_session_event(
        session.id,
        event="booking.requested",
        queue_version=session.queue_version,
        data={"booking_request_id": str(booking.id), "status": booking.status},
    )
    return resp_body


async def list_clinic_booking_requests(
    db: AsyncSession,
    *,
    clinic: Clinic,
    status_filter: str | None = None,
) -> list[BookingRequestStaffOut]:
    stmt = (
        select(BookingRequest, Patient)
        .join(Patient, Patient.id == BookingRequest.patient_id)
        .where(BookingRequest.clinic_id == clinic.id)
    )
    if status_filter:
        stmt = stmt.where(BookingRequest.status == status_filter)
    stmt = stmt.order_by(BookingRequest.requested_at.asc()).limit(100)
    rows = (await db.execute(stmt)).all()

    results: list[BookingRequestStaffOut] = []
    for br, p in rows:
        consent = (
            (
                await db.execute(
                    select(PatientContactConsent)
                    .where(
                        PatientContactConsent.patient_id == p.id,
                        PatientContactConsent.channel == "whatsapp",
                        PatientContactConsent.purpose == "service_update",
                    )
                    .order_by(PatientContactConsent.captured_at.desc())
                )
            )
            .scalars()
            .first()
        )
        results.append(
            BookingRequestStaffOut(
                id=br.id,
                clinic_id=br.clinic_id,
                patient_id=p.id,
                patient_display_name=p.display_name,
                patient_phone_masked=mask_phone(p.phone_e164),
                requested_for_date=br.requested_for_date,
                source=br.source,
                status=br.status,
                whatsapp_consent_status=consent.status if consent else None,
                requested_at=br.requested_at,
                reviewed_at=br.reviewed_at,
                queue_entry_id=br.queue_entry_id,
            )
        )
    return results


async def accept_booking_request(
    db: AsyncSession,
    *,
    clinic: Clinic,
    request_id: uuid.UUID,
    actor: User,
    queue_session_id: uuid.UUID | None = None,
    idempotency_key: str | None = None,
) -> dict:
    req_payload = {"request_id": str(request_id), "queue_session_id": str(queue_session_id)}
    scope_key = f"accept_booking:{clinic.id}:{request_id}"
    cached = await check_idempotency(db, scope_key=scope_key, idempotency_key=idempotency_key, payload=req_payload)
    if cached:
        return cached[1]

    booking = (
        await db.execute(
            select(BookingRequest)
            .where(BookingRequest.id == request_id, BookingRequest.clinic_id == clinic.id)
            .with_for_update()
        )
    ).scalar_one_or_none()
    if not booking:
        raise AppError("BOOKING_NOT_FOUND", "Booking request not found.", status_code=404)
    if booking.status != "pending":
        raise AppError(
            "BOOKING_ALREADY_PROCESSED",
            f"Booking request is already '{booking.status}'.",
            status_code=409,
        )

    if queue_session_id:
        session = (
            await db.execute(
                select(QueueSession)
                .where(QueueSession.id == queue_session_id, QueueSession.clinic_id == clinic.id)
                .with_for_update()
            )
        ).scalar_one_or_none()
    else:
        session = (
            await db.execute(
                select(QueueSession)
                .where(QueueSession.clinic_id == clinic.id, QueueSession.status == "open")
                .with_for_update()
            )
        ).scalar_one_or_none()

    if not session:
        raise AppError(
            "QUEUE_SESSION_NOT_OPEN",
            "Open a queue session before accepting booking requests.",
            status_code=409,
        )

    patient = (await db.execute(select(Patient).where(Patient.id == booking.patient_id))).scalar_one()
    entry = await allocate_queue_entry_locked(
        db,
        clinic=clinic,
        session=session,
        patient=patient,
        source="qr" if booking.source == "qr" else "online",
        actor_user_id=actor.id,
        booking_request_id=booking.id,
    )

    now = datetime.now(UTC)
    booking.status = "accepted"
    booking.reviewed_at = now
    booking.reviewed_by_user_id = actor.id
    booking.queue_entry_id = entry.id

    raw_tracking = generate_opaque_token(32)
    db.add(
        PatientTrackingToken(
            queue_entry_id=entry.id,
            token_hash=hash_opaque_token(raw_tracking),
            expires_at=now + timedelta(hours=24),
        )
    )

    await record_audit(
        db,
        clinic_id=clinic.id,
        actor_user_id=actor.id,
        action="booking_request.accepted",
        resource_type="booking_request",
        resource_id=booking.id,
        after_data={"queue_entry_id": str(entry.id), "token_number": entry.token_number},
    )
    await enqueue_outbox_event(
        db,
        clinic_id=clinic.id,
        aggregate_type="booking_request",
        aggregate_id=booking.id,
        event_type="queue.entry.created",
        payload={"entry_id": str(entry.id), "token_label": entry.token_label, "queue_version": session.queue_version},
    )
    await maybe_enqueue_whatsapp_notification(
        db,
        clinic_id=clinic.id,
        patient=patient,
        queue_entry_id=entry.id,
        template_key="booking.accepted",
        idempotency_key=f"wa:accepted:{entry.id}",
    )
    await record_analytics_event(
        db,
        event_name="booking_request.accepted",
        clinic_id=clinic.id,
        actor_user_id=actor.id,
        properties={"booking_id": str(booking.id)},
    )

    snap = await build_queue_snapshot(db, clinic, session)
    entry_dto = next(e for e in snap.entries if e.id == entry.id)

    tracking_url = f"{get_settings().web_base_url.rstrip('/')}/t/{raw_tracking}"
    resp_body = {
        "booking_request_id": str(booking.id),
        "queue_entry": {
            "id": str(entry_dto.id),
            "token_number": entry_dto.token_number,
            "token_label": entry_dto.token_label,
            "status": entry_dto.status,
            "people_ahead": entry_dto.people_ahead,
        },
        "tracking_token": raw_tracking,
        "tracking_url": tracking_url,
    }
    await store_idempotency_result(
        db,
        scope_key=scope_key,
        idempotency_key=idempotency_key,
        payload=req_payload,
        status_code=200,
        response_body=resp_body,
    )
    await db.commit()

    await realtime_hub.publish_session_event(
        session.id,
        event="queue.entry.created",
        queue_version=session.queue_version,
        data={"entry_id": str(entry.id), "token_label": entry.token_label},
    )
    return resp_body


async def reject_booking_request(
    db: AsyncSession,
    *,
    clinic: Clinic,
    request_id: uuid.UUID,
    actor: User,
    reason: str | None = None,
) -> dict:
    booking = (
        await db.execute(
            select(BookingRequest)
            .where(BookingRequest.id == request_id, BookingRequest.clinic_id == clinic.id)
            .with_for_update()
        )
    ).scalar_one_or_none()
    if not booking:
        raise AppError("BOOKING_NOT_FOUND", "Booking request not found.", status_code=404)
    if booking.status != "pending":
        raise AppError("BOOKING_ALREADY_PROCESSED", f"Booking is already '{booking.status}'.", status_code=409)

    booking.status = "rejected"
    booking.reviewed_at = datetime.now(UTC)
    booking.reviewed_by_user_id = actor.id
    booking.review_note = reason

    await record_audit(
        db,
        clinic_id=clinic.id,
        actor_user_id=actor.id,
        action="booking_request.rejected",
        resource_type="booking_request",
        resource_id=booking.id,
        after_data={"reason_present": bool(reason)},
    )
    await record_analytics_event(
        db,
        event_name="booking_request.rejected",
        clinic_id=clinic.id,
        actor_user_id=actor.id,
        properties={"reason_category": "clinic_declined"},
    )
    await db.commit()
    return {"booking_request_id": str(booking.id), "status": "rejected"}


async def get_public_booking_status(db: AsyncSession, request_token: str) -> dict:
    token_hash = hash_opaque_token(request_token)
    booking = (
        await db.execute(select(BookingRequest).where(BookingRequest.request_token_hash == token_hash))
    ).scalar_one_or_none()
    if not booking:
        raise AppError("BOOKING_TOKEN_INVALID", "Booking status link is invalid or expired.", status_code=404)

    clinic = (await db.execute(select(Clinic).where(Clinic.id == booking.clinic_id))).scalar_one()
    tracking_info = None
    if booking.queue_entry_id:
        entry = (await db.execute(select(QueueEntry).where(QueueEntry.id == booking.queue_entry_id))).scalar_one()
        tracking_info = {
            "token_label": entry.token_label,
            "entry_status": entry.status,
        }

    return {
        "clinic_name": clinic.name,
        "clinic_slug": clinic.slug,
        "status": booking.status,
        "requested_for_date": str(booking.requested_for_date),
        "queue_info": tracking_info,
        "can_cancel": booking.status == "pending",
    }


async def cancel_public_booking_by_token(db: AsyncSession, request_token: str) -> dict:
    token_hash = hash_opaque_token(request_token)
    booking = (
        await db.execute(
            select(BookingRequest).where(BookingRequest.request_token_hash == token_hash).with_for_update()
        )
    ).scalar_one_or_none()
    if not booking:
        raise AppError("BOOKING_TOKEN_INVALID", "Booking status link is invalid.", status_code=404)
    if booking.status != "pending":
        raise AppError("CANNOT_CANCEL_BOOKING", f"Cannot cancel request in '{booking.status}' status.", status_code=409)

    booking.status = "cancelled"
    await record_audit(
        db,
        clinic_id=booking.clinic_id,
        actor_user_id=None,
        actor_type="patient",
        action="booking_request.cancelled_by_patient",
        resource_type="booking_request",
        resource_id=booking.id,
    )
    await db.commit()
    return {"status": "cancelled"}


async def get_public_tracking_snapshot(db: AsyncSession, raw_tracking_token: str) -> dict:
    token_hash = hash_opaque_token(raw_tracking_token)
    now = datetime.now(UTC)
    token_row = (
        await db.execute(select(PatientTrackingToken).where(PatientTrackingToken.token_hash == token_hash))
    ).scalar_one_or_none()

    if not token_row or token_row.revoked_at is not None or token_row.expires_at <= now:
        raise AppError("TRACKING_TOKEN_INVALID", "This tracking link is invalid or has expired.", status_code=404)

    token_row.last_used_at = now

    entry = (await db.execute(select(QueueEntry).where(QueueEntry.id == token_row.queue_entry_id))).scalar_one()
    session = (await db.execute(select(QueueSession).where(QueueSession.id == entry.queue_session_id))).scalar_one()
    clinic = (await db.execute(select(Clinic).where(Clinic.id == entry.clinic_id))).scalar_one()

    all_entries = (
        (await db.execute(select(QueueEntry).where(QueueEntry.queue_session_id == session.id))).scalars().all()
    )

    orderables = [
        OrderableEntry(
            id=e.id,
            status=e.status,
            priority=e.priority,
            joined_at=e.joined_at,
            token_number=e.token_number,
        )
        for e in all_entries
    ]
    people_ahead = compute_people_ahead(orderables, entry.id) if entry.status == "waiting" else 0

    current_serving = next((e for e in all_entries if e.status == "in_consultation"), None)
    if not current_serving:
        current_serving = next((e for e in all_entries if e.status == "called"), None)

    address_parts = [p for p in [clinic.address_line, clinic.locality, clinic.city] if p]

    await record_analytics_event(
        db,
        event_name="patient_tracking.loaded",
        clinic_id=clinic.id,
        properties={"queue_status": session.status},
    )
    await db.commit()

    return {
        "clinic_name": clinic.name,
        "clinic_address": ", ".join(address_parts) if address_parts else None,
        "public_instructions": clinic.public_instructions,
        "token_label": entry.token_label,
        "status": entry.status,
        "people_ahead": people_ahead,
        "currently_called_token": current_serving.token_label if current_serving else None,
        "queue_status": session.status,
        "queue_version": session.queue_version,
        "last_updated_at": entry.last_status_changed_at.isoformat(),
        "can_cancel": entry.status == "waiting" and session.status in ("open", "paused"),
    }


async def cancel_by_tracking_token(db: AsyncSession, raw_tracking_token: str) -> dict:
    token_hash = hash_opaque_token(raw_tracking_token)
    now = datetime.now(UTC)
    token_row = (
        await db.execute(select(PatientTrackingToken).where(PatientTrackingToken.token_hash == token_hash))
    ).scalar_one_or_none()
    if not token_row or token_row.revoked_at is not None or token_row.expires_at <= now:
        raise AppError("TRACKING_TOKEN_INVALID", "This tracking link is invalid or expired.", status_code=404)

    entry = (
        await db.execute(select(QueueEntry).where(QueueEntry.id == token_row.queue_entry_id).with_for_update())
    ).scalar_one()
    if entry.status != "waiting":
        raise AppError(
            "CANNOT_CANCEL_ENTRY",
            f"You can only cancel while waiting. Current status is '{entry.status}'.",
            status_code=409,
        )

    session = (
        await db.execute(select(QueueSession).where(QueueSession.id == entry.queue_session_id).with_for_update())
    ).scalar_one()
    entry.status = "cancelled"
    entry.last_status_changed_at = now
    session.queue_version += 1

    await record_audit(
        db,
        clinic_id=entry.clinic_id,
        actor_user_id=None,
        actor_type="patient",
        action="queue_entry.cancelled_by_patient",
        resource_type="queue_entry",
        resource_id=entry.id,
    )
    await enqueue_outbox_event(
        db,
        clinic_id=entry.clinic_id,
        aggregate_type="queue_entry",
        aggregate_id=entry.id,
        event_type="queue.entry.updated",
        payload={"entry_id": str(entry.id), "status": "cancelled", "queue_version": session.queue_version},
    )
    await db.commit()

    await realtime_hub.publish_session_event(
        session.id,
        event="queue.entry.updated",
        queue_version=session.queue_version,
        data={"entry_id": str(entry.id), "status": "cancelled"},
    )
    return {"status": "cancelled"}
