from collections.abc import Iterable

PERMISSION_KEYS: tuple[str, ...] = (
    "clinic.profile.read",
    "clinic.profile.update",
    "clinic.settings.manage",
    "clinic.members.read",
    "clinic.members.invite",
    "clinic.members.role_update",
    "clinic.members.revoke",
    "queue.read",
    "queue.session.manage",
    "queue.walkin.create",
    "queue.entry.update",
    "queue.entry.call",
    "queue.entry.complete",
    "booking.read",
    "booking.review",
    "analytics.read",
    "audit.read",
    "billing.manage",
)

ROLE_DEFAULT_PERMISSIONS: dict[str, set[str]] = {
    "owner": set(PERMISSION_KEYS),
    "doctor": {
        "clinic.profile.read",
        "queue.read",
        "queue.session.manage",
        "queue.walkin.create",
        "queue.entry.update",
        "queue.entry.call",
        "queue.entry.complete",
        "booking.read",
        "booking.review",
        "analytics.read",
    },
    "clinic_admin": {
        "clinic.profile.read",
        "clinic.profile.update",
        "clinic.settings.manage",
        "clinic.members.read",
        "clinic.members.invite",
        "queue.read",
        "queue.session.manage",
        "queue.walkin.create",
        "queue.entry.update",
        "queue.entry.call",
        "queue.entry.complete",
        "booking.read",
        "booking.review",
        "analytics.read",
        "audit.read",
    },
    "receptionist": {
        "clinic.profile.read",
        "queue.read",
        "queue.walkin.create",
        "booking.read",
    },
}

RECEPTIONIST_BUNDLES: dict[str, list[str]] = {
    "basic": [
        "clinic.profile.read",
        "queue.read",
        "queue.walkin.create",
        "booking.read",
    ],
    "queue_operator": [
        "clinic.profile.read",
        "queue.read",
        "queue.walkin.create",
        "queue.entry.update",
        "queue.entry.call",
        "queue.entry.complete",
        "booking.read",
        "booking.review",
    ],
}


def resolve_permissions(role: str, overrides: dict | None = None) -> list[str]:
    base = set(ROLE_DEFAULT_PERMISSIONS.get(role, set()))
    if overrides:
        bundle = overrides.get("bundle")
        if role == "receptionist" and isinstance(bundle, str) and bundle in RECEPTIONIST_BUNDLES:
            base = set(RECEPTIONIST_BUNDLES[bundle])
        grant: Iterable[str] = overrides.get("grant") or []
        deny: Iterable[str] = overrides.get("deny") or []
        for perm in grant:
            if perm in PERMISSION_KEYS:
                base.add(perm)
        for perm in deny:
            base.discard(perm)
    return sorted(base)


def has_permission(role: str, overrides: dict | None, required: str) -> bool:
    return required in resolve_permissions(role, overrides)
