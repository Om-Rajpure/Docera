import uuid
from datetime import date, datetime

from pydantic import BaseModel, Field


class OpenQueueSessionRequest(BaseModel):
    service_date: date | None = None


class CloseQueueSessionRequest(BaseModel):
    force_close_unresolved: bool = False


class AddWalkInRequest(BaseModel):
    display_name: str = Field(min_length=1, max_length=120)
    phone_e164: str | None = Field(default=None, max_length=20)
    whatsapp_consent: bool = False


class QueueEntryActionRequest(BaseModel):
    reason: str | None = Field(default=None, max_length=300)


class RecallEntryRequest(BaseModel):
    target_status: str = Field(default="waiting", pattern="^(waiting|called)$")


class QueueEntryOut(BaseModel):
    id: uuid.UUID
    clinic_id: uuid.UUID
    queue_session_id: uuid.UUID
    patient_id: uuid.UUID
    patient_display_name: str
    patient_phone_masked: str | None
    has_phone: bool
    booking_request_id: uuid.UUID | None
    token_number: int
    token_label: str
    source: str
    status: str
    priority: int
    people_ahead: int
    joined_at: datetime
    called_at: datetime | None
    consultation_started_at: datetime | None
    completed_at: datetime | None
    last_status_changed_at: datetime


class QueueSessionOut(BaseModel):
    id: uuid.UUID
    clinic_id: uuid.UUID
    service_date: date
    session_sequence: int
    status: str
    next_token_number: int
    queue_version: int
    opened_at: datetime | None
    closed_at: datetime | None
    waiting_count: int
    called_count: int
    in_consultation_count: int
    completed_count: int
    skipped_count: int
    pending_requests_count: int
    current_entry: QueueEntryOut | None


class QueueSnapshotOut(BaseModel):
    session: QueueSessionOut
    entries: list[QueueEntryOut]
