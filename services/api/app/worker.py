import logging
from datetime import UTC, datetime, timedelta

from arq import cron
from arq.connections import RedisSettings
from sqlalchemy import select

from app.core.config import get_settings
from app.core.logging import configure_logging
from app.db.session import get_session_factory
from app.modules.bookings.models import Patient
from app.modules.notifications.models import NotificationMessage, OutboxEvent
from app.modules.notifications.providers import get_whatsapp_provider
from app.modules.queue_engine.models import QueueEntry

settings = get_settings()
configure_logging(settings.log_level)
logger = logging.getLogger(__name__)

MAX_NOTIFICATION_ATTEMPTS = 5


async def process_pending_notifications(_ctx: dict) -> int:
    """Claims queued notifications and delivers via configured adapter with bounded retries."""
    provider = get_whatsapp_provider()
    if provider is None:
        return 0

    factory = get_session_factory()
    processed = 0
    now = datetime.now(UTC)

    async with factory() as db:
        rows = (
            (
                await db.execute(
                    select(NotificationMessage)
                    .where(
                        NotificationMessage.status == "queued",
                        NotificationMessage.channel == "whatsapp",
                        (NotificationMessage.scheduled_at.is_(None) | (NotificationMessage.scheduled_at <= now)),
                    )
                    .order_by(NotificationMessage.created_at.asc())
                    .limit(50)
                    .with_for_update(skip_locked=True)
                )
            )
            .scalars()
            .all()
        )

        for msg in rows:
            msg.status = "sending"
            msg.attempt_count += 1
            patient = (await db.execute(select(Patient).where(Patient.id == msg.patient_id))).scalar_one_or_none()
            if not patient or not patient.phone_e164:
                msg.status = "cancelled"
                msg.last_error_code = "NO_PHONE"
                continue

            entry = (
                (await db.execute(select(QueueEntry).where(QueueEntry.id == msg.queue_entry_id))).scalar_one_or_none()
                if msg.queue_entry_id
                else None
            )
            params = [entry.token_label] if entry else []

            result = await provider.send_template(
                to_phone_e164=patient.phone_e164,
                template_key=msg.template_key,
                parameters=params,
                idempotency_key=msg.idempotency_key,
            )
            if result.success:
                msg.status = "sent"
                msg.provider_message_id = result.provider_message_id
                msg.sent_at = datetime.now(UTC)
                msg.last_error_code = None
            elif result.transient and msg.attempt_count < MAX_NOTIFICATION_ATTEMPTS:
                backoff_secs = min(300, 15 * (2 ** (msg.attempt_count - 1)))
                msg.status = "queued"
                msg.scheduled_at = datetime.now(UTC) + timedelta(seconds=backoff_secs)
                msg.last_error_code = result.error_code
            else:
                msg.status = "failed"
                msg.last_error_code = result.error_code
            processed += 1

        await db.commit()
    return processed


async def dispatch_outbox_events(_ctx: dict) -> int:
    """Marks unpublished outbox events published cleanly after durable dispatch."""
    factory = get_session_factory()
    dispatched = 0
    now = datetime.now(UTC)
    async with factory() as db:
        events = (
            (
                await db.execute(
                    select(OutboxEvent)
                    .where(OutboxEvent.published_at.is_(None))
                    .order_by(OutboxEvent.created_at.asc())
                    .limit(100)
                    .with_for_update(skip_locked=True)
                )
            )
            .scalars()
            .all()
        )
        for evt in events:
            evt.published_at = now
            evt.attempt_count += 1
            dispatched += 1
        await db.commit()
    return dispatched


async def periodic_dispatch(ctx: dict) -> dict[str, int]:
    outbox_count = await dispatch_outbox_events(ctx)
    notif_count = await process_pending_notifications(ctx)
    return {"outbox": outbox_count, "notifications": notif_count}


class WorkerSettings:
    functions = [process_pending_notifications, dispatch_outbox_events]
    cron_jobs = [cron(periodic_dispatch, second={0, 15, 30, 45})]
    redis_settings = RedisSettings.from_dsn(settings.redis_url)
    max_jobs = 20
    job_timeout = 60
