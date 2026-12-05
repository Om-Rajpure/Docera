import pytest


@pytest.mark.asyncio
async def test_auth_clinic_lifecycle_and_tenant_isolation(client):
    # 1. Doctor A registers
    r1 = await client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Dr. Ananya Sharma",
            "email": "ananya@clinic-a.in",
            "password": "ClinicPassword#123",
        },
    )
    assert r1.status_code == 201
    token_a = r1.json()["data"]["access_token"]
    refresh_a = r1.json()["data"]["refresh_token"]

    # 2. Doctor A creates Clinic A
    c1 = await client.post(
        "/api/v1/clinics",
        headers={"Authorization": f"Bearer {token_a}"},
        json={
            "name": "Sharma Family Clinic",
            "specialty": "General Medicine",
            "city": "Pune",
            "timezone": "Asia/Kolkata",
            "publish_immediately": True,
        },
    )
    assert c1.status_code == 201
    clinic_a_id = c1.json()["data"]["id"]
    assert c1.json()["data"]["status"] == "published"

    # 3. QR payload encodes ONLY public URL
    qr_resp = await client.get(
        f"/api/v1/clinics/{clinic_a_id}/qr",
        headers={"Authorization": f"Bearer {token_a}"},
    )
    assert qr_resp.status_code == 200
    assert "/c/sharma-family-clinic" in qr_resp.json()["data"]["public_url"]
    assert "<svg" in qr_resp.json()["data"]["qr_svg"]

    # 4. Doctor B registers and tries to access Clinic A -> 403 Forbidden
    r2 = await client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Dr. Vikram Rao",
            "email": "vikram@clinic-b.in",
            "password": "ClinicPassword#456",
        },
    )
    assert r2.status_code == 201
    token_b = r2.json()["data"]["access_token"]

    forbidden = await client.get(
        f"/api/v1/clinics/{clinic_a_id}",
        headers={"Authorization": f"Bearer {token_b}"},
    )
    assert forbidden.status_code == 403

    # 5. Doctor A invites a receptionist (basic bundle); receptionist accepts
    r_staff = await client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Priya Receptionist",
            "email": "priya@clinic-a.in",
            "password": "StaffPassword#123",
        },
    )
    assert r_staff.status_code == 201
    token_staff = r_staff.json()["data"]["access_token"]

    inv = await client.post(
        f"/api/v1/clinics/{clinic_a_id}/invitations",
        headers={"Authorization": f"Bearer {token_a}"},
        json={"email": "priya@clinic-a.in", "role": "receptionist", "permission_bundle": "basic"},
    )
    assert inv.status_code == 201
    invite_token = inv.json()["data"]["invite_token"]

    acc = await client.post(
        "/api/v1/invitations/accept",
        headers={"Authorization": f"Bearer {token_staff}"},
        json={"token": invite_token},
    )
    assert acc.status_code == 200
    membership_id = acc.json()["data"]["membership_id"]

    # Receptionist can read clinic profile but cannot update settings
    assert (
        await client.get(
            f"/api/v1/clinics/{clinic_a_id}",
            headers={"Authorization": f"Bearer {token_staff}"},
        )
    ).status_code == 200
    assert (
        await client.patch(
            f"/api/v1/clinics/{clinic_a_id}/settings",
            headers={"Authorization": f"Bearer {token_staff}"},
            json={"allow_walk_ins": False},
        )
    ).status_code == 403

    # 6. Revoke receptionist membership -> immediately blocked
    rev = await client.delete(
        f"/api/v1/clinics/{clinic_a_id}/members/{membership_id}",
        headers={"Authorization": f"Bearer {token_a}"},
    )
    assert rev.status_code == 200
    assert (
        await client.get(
            f"/api/v1/clinics/{clinic_a_id}",
            headers={"Authorization": f"Bearer {token_staff}"},
        )
    ).status_code == 403

    # 7. Refresh token rotation & logout revocation
    ref = await client.post("/api/v1/auth/refresh", json={"refresh_token": refresh_a})
    assert ref.status_code == 200
    new_access = ref.json()["data"]["access_token"]
    new_refresh = ref.json()["data"]["refresh_token"]
    assert new_refresh != refresh_a

    # Old refresh token can no longer be reused
    reuse = await client.post("/api/v1/auth/refresh", json={"refresh_token": refresh_a})
    assert reuse.status_code == 401

    # Logout revokes session
    out = await client.post(
        "/api/v1/auth/logout",
        headers={"Authorization": f"Bearer {new_access}"},
    )
    assert out.status_code == 200
    me_after = await client.get(
        "/api/v1/me",
        headers={"Authorization": f"Bearer {new_access}"},
    )
    assert me_after.status_code == 401


@pytest.mark.asyncio
async def test_receptionist_invitation_activation_and_lifecycle(client):
    # Doctor registers & creates clinic
    doc_reg = await client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Dr. Kavita Joshi",
            "email": "kavita@joshi-clinic.in",
            "password": "DoctorPassword#123",
        },
    )
    assert doc_reg.status_code == 201
    doc_token = doc_reg.json()["data"]["access_token"]

    clinic_resp = await client.post(
        "/api/v1/clinics",
        headers={"Authorization": f"Bearer {doc_token}"},
        json={
            "name": "Joshi Family Clinic",
            "city": "Pune",
            "public_phone": "9876543210",
            "publish_immediately": True,
        },
    )
    assert clinic_resp.status_code == 201
    clinic_id = clinic_resp.json()["data"]["id"]

    # Open queue session for walk-in verification
    sess = await client.post(
        f"/api/v1/clinics/{clinic_id}/queue-sessions",
        headers={"Authorization": f"Bearer {doc_token}"},
    )
    assert sess.status_code == 201
    session_id = sess.json()["data"]["id"]

    # Doctor invites a new receptionist (no existing user account)
    inv_resp = await client.post(
        f"/api/v1/clinics/{clinic_id}/invitations",
        headers={"Authorization": f"Bearer {doc_token}"},
        json={
            "full_name": "Rahul Sharma",
            "email": "rahul.desk@joshi-clinic.in",
            "phone_e164": "9123456789",
            "role": "receptionist",
            "permission_bundle": "basic",
        },
    )
    assert inv_resp.status_code == 201
    inv_data = inv_resp.json()["data"]
    assert inv_data["delivery_configured"] is False
    assert inv_data["delivery_channel"] == "manual_link"
    raw_token = inv_data["invite_token"]
    invitation_id = inv_data["invitation_id"]

    # Duplicate pending invitation is blocked
    dup_inv = await client.post(
        f"/api/v1/clinics/{clinic_id}/invitations",
        headers={"Authorization": f"Bearer {doc_token}"},
        json={
            "full_name": "Rahul Sharma",
            "email": "RAHUL.DESK@joshi-clinic.in",
            "phone_e164": "9123456789",
            "role": "receptionist",
            "permission_bundle": "basic",
        },
    )
    assert dup_inv.status_code == 409

    # Resend rotates token and invalidates old token
    resend_resp = await client.post(
        f"/api/v1/clinics/{clinic_id}/invitations/{invitation_id}/resend",
        headers={"Authorization": f"Bearer {doc_token}"},
    )
    assert resend_resp.status_code == 200
    new_raw_token = resend_resp.json()["data"]["invite_token"]
    assert new_raw_token != raw_token

    old_preview = await client.get(f"/api/v1/public/invitations/{raw_token}")
    assert old_preview.status_code == 404

    preview = await client.get(f"/api/v1/public/invitations/{new_raw_token}")
    assert preview.status_code == 200
    assert preview.json()["data"]["clinic_name"] == "Joshi Family Clinic"
    assert preview.json()["data"]["full_name"] == "Rahul Sharma"
    assert preview.json()["data"]["has_existing_account"] is False

    # Receptionist activates account with own password
    act = await client.post(
        f"/api/v1/public/invitations/{new_raw_token}/activate",
        json={
            "full_name": "Rahul Sharma",
            "password": "ReceptionPassword#123",
            "phone_e164": "9123456789",
        },
    )
    assert act.status_code == 200
    rec_token = act.json()["data"]["access_token"]
    membership_id = act.json()["data"]["membership_id"]

    # Reusing accepted invitation is blocked
    reuse_act = await client.post(
        f"/api/v1/public/invitations/{new_raw_token}/activate",
        json={"full_name": "Rahul Sharma", "password": "OtherPassword#123"},
    )
    assert reuse_act.status_code == 409

    # Receptionist CAN read queue, add walk-in, read bookings, and read QR
    assert (
        await client.get(
            f"/api/v1/clinics/{clinic_id}/queue-sessions",
            headers={"Authorization": f"Bearer {rec_token}"},
        )
    ).status_code == 200
    walkin = await client.post(
        f"/api/v1/clinics/{clinic_id}/queue-sessions/{session_id}/walk-ins",
        headers={"Authorization": f"Bearer {rec_token}"},
        json={"display_name": "Suresh Walkin", "phone_e164": None, "whatsapp_consent": False},
    )
    assert walkin.status_code == 201
    assert (
        await client.get(
            f"/api/v1/clinics/{clinic_id}/qr",
            headers={"Authorization": f"Bearer {rec_token}"},
        )
    ).status_code == 200

    # Receptionist CANNOT change operating hours, clinic details, settings, or staff
    assert (
        await client.put(
            f"/api/v1/clinics/{clinic_id}/operating-hours",
            headers={"Authorization": f"Bearer {rec_token}"},
            json={"hours": [{"weekday": 0, "is_closed": True, "opens_at": None, "closes_at": None}]},
        )
    ).status_code == 403
    assert (
        await client.patch(
            f"/api/v1/clinics/{clinic_id}",
            headers={"Authorization": f"Bearer {rec_token}"},
            json={"name": "Hijacked Name"},
        )
    ).status_code == 403
    assert (
        await client.get(
            f"/api/v1/clinics/{clinic_id}/members",
            headers={"Authorization": f"Bearer {rec_token}"},
        )
    ).status_code == 403

    # Doctor deactivates receptionist -> blocked immediately, then reactivated -> works again
    deact = await client.patch(
        f"/api/v1/clinics/{clinic_id}/members/{membership_id}",
        headers={"Authorization": f"Bearer {doc_token}"},
        json={"status": "suspended"},
    )
    assert deact.status_code == 200
    assert (
        await client.get(
            f"/api/v1/clinics/{clinic_id}/queue-sessions",
            headers={"Authorization": f"Bearer {rec_token}"},
        )
    ).status_code == 403

    react = await client.patch(
        f"/api/v1/clinics/{clinic_id}/members/{membership_id}",
        headers={"Authorization": f"Bearer {doc_token}"},
        json={"status": "active"},
    )
    assert react.status_code == 200
    assert (
        await client.get(
            f"/api/v1/clinics/{clinic_id}/queue-sessions",
            headers={"Authorization": f"Bearer {rec_token}"},
        )
    ).status_code == 200

    # Doctor removes membership -> historical walk-in entry remains intact
    rem = await client.delete(
        f"/api/v1/clinics/{clinic_id}/members/{membership_id}",
        headers={"Authorization": f"Bearer {doc_token}"},
    )
    assert rem.status_code == 200
    assert (
        await client.get(
            f"/api/v1/clinics/{clinic_id}/queue-sessions",
            headers={"Authorization": f"Bearer {rec_token}"},
        )
    ).status_code == 403
    entries = await client.get(
        f"/api/v1/clinics/{clinic_id}/queue-sessions/{session_id}/entries",
        headers={"Authorization": f"Bearer {doc_token}"},
    )
    assert entries.status_code == 200
    assert len(entries.json()["data"]["entries"]) == 1
