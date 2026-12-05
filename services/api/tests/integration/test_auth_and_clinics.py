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
