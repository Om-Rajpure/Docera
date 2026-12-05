from app.modules.identity.permissions import has_permission, resolve_permissions


def test_owner_has_all_permissions():
    perms = resolve_permissions("owner")
    assert "clinic.members.revoke" in perms
    assert "queue.entry.call" in perms
    assert "billing.manage" in perms


def test_doctor_cannot_manage_members_or_billing():
    assert has_permission("doctor", None, "queue.entry.call") is True
    assert has_permission("doctor", None, "queue.walkin.create") is True
    assert has_permission("doctor", None, "clinic.members.invite") is False
    assert has_permission("doctor", None, "billing.manage") is False


def test_receptionist_bundles_and_overrides():
    assert has_permission("receptionist", {"bundle": "basic"}, "queue.walkin.create") is True
    assert has_permission("receptionist", {"bundle": "basic"}, "queue.entry.call") is False
    assert has_permission("receptionist", {"bundle": "queue_operator"}, "queue.entry.call") is True
    assert (
        has_permission("receptionist", {"bundle": "queue_operator", "deny": ["queue.entry.call"]}, "queue.entry.call")
        is False
    )
