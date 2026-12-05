import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import mask_phone
from app.modules.bookings.models import Patient, PatientContactConsent
from app.modules.notifications.models import NotificationMessage, OutboxEvent


async def enqueue_outbox_event(
    db: AsyncSession,
    *,
    clinic_id: uuid.UUID | None,
    aggregate_type: str,
    aggregate_id: uuid.UUID,
    event_type: str,
    payload: dict[str, Any],
) -> OutboxEvent:
    evt = OutboxEvent(
        clinic_id=clinic_id,
        aggregate_type=aggregate_type,
        aggregate_id=aggregate_id,
        event_type=event_type,
        event_version=1,
        payload=payload,
        occurred_at=datetime.now(UTC),
    )
    db.add(evt)
    return evt


async def maybe_enqueue_whatsapp_notification(
    db: AsyncSession,
    *,
    clinic_id: uuid.UUID,
    patient: Patient,
    queue_entry_id: uuid.UUID | None,
    template_key: str,
    idempotency_key: str,
) -> NotificationMessage | None:
    """Create a queued WhatsApp notification ONLY if patient has phone and explicit granted consent."""
    if not patient.phone_e164:
        return None

    consent = (
        (
            await db.execute(
                select(PatientContactConsent)
                .where(
                    PatientContactConsent.clinic_id == clinic_id,
                    PatientContactConsent.patient_id == patient.id,
                    PatientContactConsent.channel == "whatsapp",
                    PatientContactConsent.purpose == "service_update",
                )
                .order_by(PatientContactConsent.captured_at.desc())
            )
        )
        .scalars()
        .first()
    )

    if not consent or consent.status != "granted":
        return None

    existing = (
        await db.execute(select(NotificationMessage).where(NotificationMessage.idempotency_key == idempotency_key))
    ).scalar_one_or_none()
    if existing:
        return existing

    msg = NotificationMessage(
        clinic_id=clinic_id,
        queue_entry_id=queue_entry_id,
        patient_id=patient.id,
        channel="whatsapp",
        template_key=template_key,
        recipient_reference=mask_phone(patient.phone_e164),
        idempotency_key=idempotency_key,
        status="queued",
        scheduled_at=datetime.now(UTC),
    )
    db.add(msg)
    return msg
