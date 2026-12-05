import hashlib
import hmac
import json
import uuid

import pytest
from sqlalchemy import select

from app.core.config import get_settings
from app.modules.identity.models import PlatformAdminMembership, User
from app.modules.notifications.models import NotificationMessage
from app.modules.notifications.providers import ProviderSendResult
from app.worker import dispatch_outbox_events, process_pending_notifications


@pytest.mark.asyncio
async def test_full_clinic_queue_booking_tracking_and_notification_isolation(client, db_session, monkeypatch):
    # 1. Doctor registers & creates clinic
    reg = await client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Dr. Kavita Deshmukh",
            "email": "kavita@docera-clinic.in",
            "password": "StrongPassword#99",
        },
    )
    assert reg.status_code == 201
    doc_token = reg.json()["data"]["access_token"]
    doc_id = uuid.UUID(reg.json()["data"]["user"]["id"])

    clinic_resp = await client.post(
        "/api/v1/clinics",
        headers={"Authorization": f"Bearer {doc_token}"},
        json={
            "name": "Deshmukh Health Clinic",
            "slug": "deshmukh-health",
            "specialty": "Pediatrics",
            "address_line": "12 MG Road",
            "city": "Pune",
            "timezone": "Asia/Kolkata",
            "publish_immediately": True,
        },
    )
    assert clinic_resp.status_code == 201
    clinic_id = clinic_resp.json()["data"]["id"]

    # 2. Doctor opens queue session
    sess_resp = await client.post(
        f"/api/v1/clinics/{clinic_id}/queue-sessions",
        headers={"Authorization": f"Bearer {doc_token}"},
    )
    assert sess_resp.status_code == 201
    session_id = sess_resp.json()["data"]["id"]

    # 3. Doctor adds walk-in WITHOUT phone number (token 1)
    walkin_resp = await client.post(
        f"/api/v1/clinics/{clinic_id}/queue-sessions/{session_id}/walk-ins",
        headers={"Authorization": f"Bearer {doc_token}", "Idempotency-Key": "wk-1"},
        json={"display_name": "Ramesh Walkin", "phone_e164": None},
    )
    assert walkin_resp.status_code == 201
    assert walkin_resp.json()["data"]["token_number"] == 1
    assert walkin_resp.json()["data"]["has_phone"] is False

    # Retry same idempotency key -> returns exact same token 1 without creating duplicate
    walkin_retry = await client.post(
        f"/api/v1/clinics/{clinic_id}/queue-sessions/{session_id}/walk-ins",
        headers={"Authorization": f"Bearer {doc_token}", "Idempotency-Key": "wk-1"},
        json={"display_name": "Ramesh Walkin", "phone_e164": None},
    )
    assert walkin_retry.status_code == 201
    assert walkin_retry.json()["data"]["id"] == walkin_resp.json()["data"]["id"]

    # 4. Patient views public clinic page & submits booking request
    pub_clinic = await client.get("/api/v1/public/clinics/deshmukh-health")
    assert pub_clinic.status_code == 200
    assert pub_clinic.json()["data"]["accepting_bookings"] is True
    assert "Ramesh" not in pub_clinic.text

    book_resp = await client.post(
        "/api/v1/public/clinics/deshmukh-health/booking-requests",
        headers={"Idempotency-Key": "bk-1"},
        json={
            "patient": {"display_name": "Meera Online", "phone_e164": "+919876543210"},
            "source": "qr",
            "contact_consent": {
                "channel": "whatsapp",
                "purpose": "service_update",
                "status": "granted",
                "notice_version": "v1",
            },
        },
    )
    assert book_resp.status_code == 201
    booking_id = book_resp.json()["data"]["booking_request_id"]
    req_status_token = book_resp.json()["data"]["request_status_token"]
    assert book_resp.json()["data"]["status"] == "pending"

    # Patient checks pending status
    bstat = await client.get(f"/api/v1/public/booking-status/{req_status_token}")
    assert bstat.status_code == 200
    assert bstat.json()["data"]["status"] == "pending"

    # 5. Doctor accepts booking -> receives token 2 and opaque tracking link
    acc = await client.post(
        f"/api/v1/clinics/{clinic_id}/booking-requests/{booking_id}/accept",
        headers={"Authorization": f"Bearer {doc_token}", "Idempotency-Key": "acc-1"},
        json={"queue_session_id": session_id},
    )
    assert acc.status_code == 200
    tracking_token = acc.json()["data"]["tracking_token"]
    assert acc.json()["data"]["queue_entry"]["token_number"] == 2
    assert acc.json()["data"]["queue_entry"]["people_ahead"] == 1

    # 6. Patient tracks own token -> sees 1 person ahead, NO other patient's name or phone
    track = await client.get(f"/api/v1/public/track/{tracking_token}")
    assert track.status_code == 200
    tdata = track.json()["data"]
    assert tdata["token_label"] == "2"
    assert tdata["people_ahead"] == 1
    assert "Ramesh" not in track.text
    assert "9876543210" not in track.text

    # Patient tracking token CANNOT access staff endpoints
    staff_attempt = await client.get(
        f"/api/v1/clinics/{clinic_id}/queue-sessions/{session_id}/entries",
        headers={"Authorization": f"Bearer {tracking_token}"},
    )
    assert staff_attempt.status_code == 401

    # 7. Doctor calls Next Patient -> token 1 (walk-in) becomes called; Meera has 0 people ahead
    nxt1 = await client.post(
        f"/api/v1/clinics/{clinic_id}/queue-sessions/{session_id}/next-patient",
        headers={"Authorization": f"Bearer {doc_token}", "Idempotency-Key": "nxt-1"},
    )
    assert nxt1.status_code == 200
    assert nxt1.json()["data"]["session"]["current_entry"]["token_label"] == "1"

    track2 = await client.get(f"/api/v1/public/track/{tracking_token}")
    assert track2.json()["data"]["people_ahead"] == 0
    assert track2.json()["data"]["currently_called_token"] == "1"

    # 8. Simulate WhatsApp provider failure -> queue state remains valid, notification records failure
    class FailingProvider:
        async def send_template(self, **_kwargs):
            return ProviderSendResult(success=False, error_code="SIMULATED_OUTAGE", transient=False)

    monkeypatch.setattr("app.worker.get_whatsapp_provider", lambda: FailingProvider())
    processed = await process_pending_notifications({})
    assert processed >= 1
    await dispatch_outbox_events({})

    failed_msgs = (
        (await db_session.execute(select(NotificationMessage).where(NotificationMessage.status == "failed")))
        .scalars()
        .all()
    )
    assert len(failed_msgs) >= 1
    assert failed_msgs[0].last_error_code == "SIMULATED_OUTAGE"

    # Queue entry 2 is STILL intact and waiting!
    track_after_wa_fail = await client.get(f"/api/v1/public/track/{tracking_token}")
    assert track_after_wa_fail.status_code == 200
    assert track_after_wa_fail.json()["data"]["status"] == "waiting"

    # 9. Webhook signature verification check
    bad_wh = await client.post(
        "/api/v1/integrations/whatsapp/webhooks/meta",
        content=b'{"statuses": []}',
        headers={"X-Hub-Signature-256": "sha256=invalid"},
    )
    assert bad_wh.status_code == 401

    wh_body = json.dumps({"statuses": [{"id": "nonexistent", "status": "delivered"}]}).encode("utf-8")
    sig = (
        "sha256="
        + hmac.new(get_settings().whatsapp_webhook_secret.encode("utf-8"), wh_body, hashlib.sha256).hexdigest()
    )
    good_wh = await client.post(
        "/api/v1/integrations/whatsapp/webhooks/meta",
        content=wh_body,
        headers={"X-Hub-Signature-256": sig},
    )
    assert good_wh.status_code == 200

    # 10. Non-admin cannot hit /admin/overview; grant platform admin -> succeeds
    no_admin = await client.get("/api/v1/admin/overview", headers={"Authorization": f"Bearer {doc_token}"})
    assert no_admin.status_code == 403

    db_session.add(PlatformAdminMembership(user_id=doc_id, platform_role="super_admin", status="active"))
    await db_session.commit()

    yes_admin = await client.get("/api/v1/admin/overview", headers={"Authorization": f"Bearer {doc_token}"})
    assert yes_admin.status_code == 200
    assert yes_admin.json()["data"]["clinics"]["total"] >= 1

    # Verify user exists check
    assert (await db_session.execute(select(User).where(User.id == doc_id))).scalar_one()
