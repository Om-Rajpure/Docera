import uuid

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from app.main import app


def test_websocket_staff_and_patient_auth_and_broadcast(setup_test_db):
    with TestClient(app) as tc:
        reg = tc.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Dr. WebSocket",
                "email": f"ws-{uuid.uuid4().hex[:6]}@docera-clinic.in",
                "password": "StrongPassword#99",
            },
        )
        assert reg.status_code == 201
        token = reg.json()["data"]["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        clinic = tc.post(
            "/api/v1/clinics",
            headers=headers,
            json={"name": "WS Clinic", "timezone": "Asia/Kolkata", "publish_immediately": True},
        )
        clinic_id = clinic.json()["data"]["id"]
        slug = clinic.json()["data"]["slug"]

        sess = tc.post(f"/api/v1/clinics/{clinic_id}/queue-sessions", headers=headers)
        session_id = sess.json()["data"]["id"]

        # Authenticated staff WS receives initial snapshot_required with queue_version
        with tc.websocket_connect(f"/api/v1/ws/queue-sessions/{session_id}?token={token}") as ws:
            hello = ws.receive_json()
            assert hello["event"] == "queue.snapshot_required"
            assert hello["queue_version"] == 1

            # Mutating queue via REST triggers live WS event
            wk = tc.post(
                f"/api/v1/clinics/{clinic_id}/queue-sessions/{session_id}/walk-ins",
                headers={**headers, "Idempotency-Key": "ws-wk-1"},
                json={"display_name": "WS Patient", "phone_e164": None},
            )
            assert wk.status_code == 201
            evt = ws.receive_json()
            assert evt["event"] == "queue.entry.created"
            assert evt["queue_version"] == 2

        # Patient tracking WS accepts valid tracking token
        bk = tc.post(
            f"/api/v1/public/clinics/{slug}/booking-requests",
            json={
                "patient": {"display_name": "WS Online", "phone_e164": "+919822334455"},
                "source": "web",
                "contact_consent": {
                    "channel": "whatsapp",
                    "purpose": "service_update",
                    "status": "denied",
                },
            },
        )
        bk_id = bk.json()["data"]["booking_request_id"]
        acc = tc.post(
            f"/api/v1/clinics/{clinic_id}/booking-requests/{bk_id}/accept",
            headers={**headers, "Idempotency-Key": "ws-acc-1"},
            json={"queue_session_id": session_id},
        )
        trk_token = acc.json()["data"]["tracking_token"]
        with tc.websocket_connect(f"/api/v1/ws/track/{trk_token}") as pws:
            pws.send_text("ping")
            assert pws.receive_text() == "pong"

    # Unauthenticated WS connection must be rejected (separate clean client without cookies)
    with TestClient(app) as unauth_tc:
        with pytest.raises(WebSocketDisconnect) as exc_info:
            with unauth_tc.websocket_connect(f"/api/v1/ws/queue-sessions/{session_id}") as unauth_ws:
                unauth_ws.receive_text()
        assert exc_info.value.code == 4401
