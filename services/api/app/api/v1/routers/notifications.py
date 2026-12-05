import json
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, Header, Query, Request, Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import ClinicAuthContext, require_clinic_permission
from app.core.config import get_settings
from app.core.exceptions import AppError
from app.core.responses import ok_response
from app.db.session import get_db_session
from app.modules.notifications.models import NotificationMessage
from app.modules.notifications.providers import verify_whatsapp_webhook_signature

router = APIRouter(tags=["Notifications & Webhooks"])


@router.get("/clinics/{clinic_id}/notifications")
async def list_clinic_notifications(
    limit: int = Query(default=50, ge=1, le=200),
    ctx: ClinicAuthContext = Depends(require_clinic_permission("queue.read")),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    rows = (
        (
            await db.execute(
                select(NotificationMessage)
                .where(NotificationMessage.clinic_id == ctx.clinic.id)
                .order_by(NotificationMessage.created_at.desc())
                .limit(limit)
            )
        )
        .scalars()
        .all()
    )
    return ok_response(
        [
            {
                "id": str(n.id),
                "channel": n.channel,
                "template_key": n.template_key,
                "recipient_reference": n.recipient_reference,
                "status": n.status,
                "attempt_count": n.attempt_count,
                "last_error_code": n.last_error_code,
                "sent_at": n.sent_at.isoformat() if n.sent_at else None,
                "delivered_at": n.delivered_at.isoformat() if n.delivered_at else None,
                "created_at": n.created_at.isoformat(),
            }
            for n in rows
        ]
    )


@router.get("/integrations/whatsapp/webhooks/{provider}")
async def verify_whatsapp_webhook(
    provider: str,
    hub_mode: str | None = Query(default=None, alias="hub.mode"),
    hub_verify_token: str | None = Query(default=None, alias="hub.verify_token"),
    hub_challenge: str | None = Query(default=None, alias="hub.challenge"),
) -> Response:
    settings = get_settings()
    if hub_mode == "subscribe" and hub_verify_token == settings.whatsapp_webhook_verify_token and hub_challenge:
        return Response(content=hub_challenge, media_type="text/plain")
    raise AppError("WEBHOOK_VERIFICATION_FAILED", "Invalid webhook verification token.", status_code=403)


@router.post("/integrations/whatsapp/webhooks/{provider}")
async def receive_whatsapp_webhook(
    provider: str,
    request: Request,
    x_hub_signature_256: str | None = Header(default=None, alias="X-Hub-Signature-256"),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    raw_body = await request.body()
    if not verify_whatsapp_webhook_signature(raw_body, x_hub_signature_256):
        raise AppError("INVALID_WEBHOOK_SIGNATURE", "Webhook signature verification failed.", status_code=401)

    try:
        payload = json.loads(raw_body.decode("utf-8"))
    except json.JSONDecodeError as exc:
        raise AppError("INVALID_JSON", "Malformed JSON webhook payload.", status_code=400) from exc

    statuses = payload.get("statuses") or []
    updated = 0
    for st in statuses:
        provider_msg_id = st.get("id")
        raw_status = st.get("status")
        if not provider_msg_id or not raw_status:
            continue
        msg = (
            await db.execute(
                select(NotificationMessage).where(NotificationMessage.provider_message_id == provider_msg_id)
            )
        ).scalar_one_or_none()
        if not msg:
            continue

        mapped = {
            "sent": "sent",
            "delivered": "delivered",
            "read": "delivered",
            "failed": "failed",
        }.get(raw_status)
        if not mapped or msg.status == mapped:
            continue

        msg.status = mapped
        if mapped == "delivered":
            msg.delivered_at = msg.delivered_at or datetime.now(UTC)
        elif mapped == "failed":
            msg.last_error_code = st.get("error_code") or "PROVIDER_DELIVERY_FAILED"
        updated += 1

    await db.commit()
    return ok_response({"processed": True, "updated": updated})
