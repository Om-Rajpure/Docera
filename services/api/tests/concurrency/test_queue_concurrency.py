import asyncio
import uuid

import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app


@pytest.mark.asyncio
async def test_concurrent_walkins_never_duplicate_tokens(setup_test_db):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://testserver") as ac:
        reg = await ac.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Dr. Concurrency Test",
                "email": f"conc-{uuid.uuid4().hex[:6]}@docera-clinic.in",
                "password": "StrongPassword#99",
            },
        )
        token = reg.json()["data"]["access_token"]
        clinic = await ac.post(
            "/api/v1/clinics",
            headers={"Authorization": f"Bearer {token}"},
            json={"name": "Concurrency Clinic", "timezone": "Asia/Kolkata", "publish_immediately": True},
        )
        clinic_id = clinic.json()["data"]["id"]
        sess = await ac.post(
            f"/api/v1/clinics/{clinic_id}/queue-sessions",
            headers={"Authorization": f"Bearer {token}"},
        )
        session_id = sess.json()["data"]["id"]

        async def create_walkin(i: int):
            return await ac.post(
                f"/api/v1/clinics/{clinic_id}/queue-sessions/{session_id}/walk-ins",
                headers={
                    "Authorization": f"Bearer {token}",
                    "Idempotency-Key": f"conc-wk-{i}-{uuid.uuid4().hex[:6]}",
                },
                json={"display_name": f"Patient {i}", "phone_e164": None},
            )

        responses = await asyncio.gather(*[create_walkin(i) for i in range(10)])
        assert all(r.status_code == 201 for r in responses), [r.text for r in responses]
        tokens = [r.json()["data"]["token_number"] for r in responses]
        assert len(set(tokens)) == 10
        assert sorted(tokens) == list(range(1, 11))

        # Concurrent booking acceptances on the same booking -> only 1 succeeds
        bk = await ac.post(
            f"/api/v1/public/clinics/{clinic.json()['data']['slug']}/booking-requests",
            json={
                "patient": {"display_name": "Race Booking", "phone_e164": "+919811122233"},
                "source": "web",
                "contact_consent": {"channel": "whatsapp", "purpose": "service_update", "status": "granted"},
            },
        )
        bk_id = bk.json()["data"]["booking_request_id"]

        accept_resps = await asyncio.gather(
            ac.post(
                f"/api/v1/clinics/{clinic_id}/booking-requests/{bk_id}/accept",
                headers={"Authorization": f"Bearer {token}", "Idempotency-Key": "race-acc-1"},
                json={"queue_session_id": session_id},
            ),
            ac.post(
                f"/api/v1/clinics/{clinic_id}/booking-requests/{bk_id}/accept",
                headers={"Authorization": f"Bearer {token}", "Idempotency-Key": "race-acc-2"},
                json={"queue_session_id": session_id},
            ),
        )
        statuses = sorted(r.status_code for r in accept_resps)
        assert statuses == [200, 409]
