"""Smoke test runner against a live Docera API instance."""

import os
import sys
import uuid
import httpx

API_BASE = os.environ.get("DOCERA_SMOKE_API_URL", "http://localhost:8000").rstrip("/")


def main() -> int:
    with httpx.Client(base_url=API_BASE, timeout=10.0) as client:
        h = client.get("/health")
        h.raise_for_status()
        r = client.get("/ready")
        r.raise_for_status()

        email = f"smoke-{uuid.uuid4().hex[:6]}@docera-smoke.in"
        reg = client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Smoke Doctor",
                "email": email,
                "password": "SmokePassword#2026",
            },
        )
        reg.raise_for_status()
        token = reg.json()["data"]["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        clinic = client.post(
            "/api/v1/clinics",
            headers=headers,
            json={
                "name": "Smoke Test Clinic",
                "timezone": "Asia/Kolkata",
                "publish_immediately": True,
            },
        )
        clinic.raise_for_status()
        clinic_id = clinic.json()["data"]["id"]
        slug = clinic.json()["data"]["slug"]

        sess = client.post(f"/api/v1/clinics/{clinic_id}/queue-sessions", headers=headers)
        sess.raise_for_status()
        session_id = sess.json()["data"]["id"]

        wk = client.post(
            f"/api/v1/clinics/{clinic_id}/queue-sessions/{session_id}/walk-ins",
            headers={**headers, "Idempotency-Key": f"smoke-wk-{uuid.uuid4().hex}"},
            json={"display_name": "Walkin NoPhone", "phone_e164": None},
        )
        wk.raise_for_status()
        assert wk.json()["data"]["token_number"] == 1

        bk = client.post(
            f"/api/v1/public/clinics/{slug}/booking-requests",
            json={
                "patient": {"display_name": "Online Patient", "phone_e164": "+919876543210"},
                "source": "web",
                "contact_consent": {
                    "channel": "whatsapp",
                    "purpose": "service_update",
                    "status": "granted",
                },
            },
        )
        bk.raise_for_status()
        bk_id = bk.json()["data"]["booking_request_id"]

        acc = client.post(
            f"/api/v1/clinics/{clinic_id}/booking-requests/{bk_id}/accept",
            headers={**headers, "Idempotency-Key": f"smoke-acc-{uuid.uuid4().hex}"},
            json={"queue_session_id": session_id},
        )
        acc.raise_for_status()
        trk_token = acc.json()["data"]["tracking_token"]

        trk = client.get(f"/api/v1/public/track/{trk_token}")
        trk.raise_for_status()
        assert trk.json()["data"]["people_ahead"] == 1

        nxt = client.post(
            f"/api/v1/clinics/{clinic_id}/queue-sessions/{session_id}/next-patient",
            headers={**headers, "Idempotency-Key": f"smoke-nxt-{uuid.uuid4().hex}"},
        )
        nxt.raise_for_status()
        assert nxt.json()["data"]["session"]["current_entry"]["token_number"] == 1

        print("ALL SMOKE CHECKS PASSED")
    return 0


if __name__ == "__main__":
    sys.exit(main())
