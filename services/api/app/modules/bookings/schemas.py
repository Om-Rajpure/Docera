import uuid
from datetime import date, datetime

from pydantic import BaseModel, Field


class PublicPatientInfo(BaseModel):
    display_name: str = Field(min_length=1, max_length=120)
    phone_e164: str = Field(min_length=8, max_length=20)


class ContactConsentInput(BaseModel):
    channel: str = Field(default="whatsapp", pattern="^(whatsapp|sms)$")
    purpose: str = Field(default="service_update", pattern="^(service_update)$")
    status: str = Field(pattern="^(granted|denied)$")
    notice_version: str = Field(default="v1", max_length=20)


class PublicBookingCreateRequest(BaseModel):
    patient: PublicPatientInfo
    requested_for_date: date | None = None
    source: str = Field(default="web", pattern="^(web|qr)$")
    contact_consent: ContactConsentInput


class AcceptBookingRequest(BaseModel):
    queue_session_id: uuid.UUID | None = None


class RejectBookingRequest(BaseModel):
    reason: str | None = Field(default=None, max_length=300)


class BookingRequestStaffOut(BaseModel):
    id: uuid.UUID
    clinic_id: uuid.UUID
    patient_id: uuid.UUID
    patient_display_name: str
    patient_phone_masked: str | None
    requested_for_date: date
    source: str
    status: str
    whatsapp_consent_status: str | None
    requested_at: datetime
    reviewed_at: datetime | None
    queue_entry_id: uuid.UUID | None
