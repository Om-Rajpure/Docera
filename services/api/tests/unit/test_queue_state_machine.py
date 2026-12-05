import uuid
from datetime import UTC, datetime, timedelta

import pytest

from app.core.exceptions import AppError
from app.modules.queue_engine.state_machine import (
    OrderableEntry,
    compute_people_ahead,
    format_token_label,
    validate_entry_transition,
)


def test_valid_and_invalid_queue_transitions():
    validate_entry_transition("waiting", "called")
    validate_entry_transition("called", "in_consultation")
    validate_entry_transition("in_consultation", "completed")
    validate_entry_transition("skipped", "waiting")

    with pytest.raises(AppError) as exc:
        validate_entry_transition("completed", "waiting")
    assert exc.value.code == "INVALID_QUEUE_TRANSITION"

    with pytest.raises(AppError):
        validate_entry_transition("cancelled", "called")


def test_people_ahead_excludes_skipped_completed_and_cancelled():
    base = datetime.now(UTC)
    id1, id2, id3, id4, id5 = [uuid.uuid4() for _ in range(5)]
    entries = [
        OrderableEntry(id=id1, status="completed", priority=0, joined_at=base, token_number=1),
        OrderableEntry(id=id2, status="skipped", priority=0, joined_at=base + timedelta(minutes=1), token_number=2),
        OrderableEntry(id=id3, status="waiting", priority=0, joined_at=base + timedelta(minutes=2), token_number=3),
        OrderableEntry(id=id4, status="cancelled", priority=0, joined_at=base + timedelta(minutes=3), token_number=4),
        OrderableEntry(id=id5, status="waiting", priority=0, joined_at=base + timedelta(minutes=4), token_number=5),
    ]
    assert compute_people_ahead(entries, id3) == 0
    assert compute_people_ahead(entries, id5) == 1


def test_format_token_label():
    assert format_token_label(7, "") == "7"
    assert format_token_label(7, "A") == "A-007"
