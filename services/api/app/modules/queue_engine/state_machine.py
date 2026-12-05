from dataclasses import dataclass
from datetime import datetime
from uuid import UUID

from app.core.exceptions import AppError

ALLOWED_ENTRY_TRANSITIONS: dict[str, set[str]] = {
    "waiting": {"called", "in_consultation", "skipped", "cancelled", "no_show"},
    "called": {"in_consultation", "waiting", "skipped", "no_show", "cancelled", "completed"},
    "in_consultation": {"completed"},
    "skipped": {"waiting", "called", "no_show", "cancelled"},
    "no_show": {"waiting", "cancelled"},
    "completed": set(),
    "cancelled": set(),
}

TERMINAL_STATES: frozenset[str] = frozenset({"completed", "cancelled"})
ELIGIBLE_WAITING_STATES: frozenset[str] = frozenset({"waiting"})
ACTIVE_SERVING_STATES: frozenset[str] = frozenset({"called", "in_consultation"})


def validate_entry_transition(current_status: str, target_status: str) -> None:
    allowed = ALLOWED_ENTRY_TRANSITIONS.get(current_status, set())
    if target_status not in allowed:
        raise AppError(
            "INVALID_QUEUE_TRANSITION",
            f"Cannot transition queue entry from '{current_status}' to '{target_status}'.",
            status_code=422,
            details={"current_status": current_status, "target_status": target_status},
        )


def format_token_label(token_number: int, prefix: str = "") -> str:
    clean = (prefix or "").strip()
    if clean:
        return f"{clean}-{token_number:03d}"
    return str(token_number)


@dataclass(frozen=True)
class OrderableEntry:
    id: UUID
    status: str
    priority: int
    joined_at: datetime
    token_number: int


def sort_waiting_entries(entries: list[OrderableEntry]) -> list[OrderableEntry]:
    eligible = [e for e in entries if e.status in ELIGIBLE_WAITING_STATES]
    return sorted(eligible, key=lambda e: (-e.priority, e.joined_at, e.token_number))


def compute_people_ahead(entries: list[OrderableEntry], target_id: UUID) -> int:
    ordered = sort_waiting_entries(entries)
    for idx, entry in enumerate(ordered):
        if entry.id == target_id:
            return idx
    # If target is already called/in_consultation/terminal, 0 eligible waiting patients are ahead
    return 0
