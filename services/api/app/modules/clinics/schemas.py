import re
import uuid
from datetime import datetime, time

from pydantic import BaseModel, EmailStr, Field, field_validator

INDIAN_MOBILE_PATTERN = re.compile(r"^[6-9]\d{9}$")


def _validate_optional_public_phone(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    if not INDIAN_MOBILE_PATTERN.fullmatch(cleaned):
        raise ValueError("Public clinic phone must be a valid 10-digit Indian mobile number starting with 6-9.")
    return cleaned


class OperatingHourItem(BaseModel):
    weekday: int = Field(ge=0, le=6)
    opens_at: time | None = None
    closes_at: time | None = None
    is_closed: bool = False


class CreateClinicRequest(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    slug: str | None = Field(default=None, min_length=3, max_length=100, pattern=r"^[a-z0-9-]+$")
    specialty: str | None = Field(default=None, max_length=120)
    public_phone: str | None = Field(default=None, max_length=30)
    public_instructions: str | None = Field(default=None, max_length=1000)
    address_line: str | None = Field(default=None, max_length=255)
    locality: str | None = Field(default=None, max_length=120)
    city: str | None = Field(default=None, max_length=100)
    state: str | None = Field(default=None, max_length=100)
    postal_code: str | None = Field(default=None, max_length=20)
    country_code: str = Field(default="IN", min_length=2, max_length=2)
    timezone: str = Field(default="Asia/Kolkata", max_length=64)
    publish_immediately: bool = False

    @field_validator("public_phone")
    @classmethod
    def validate_public_phone(cls, value: str | None) -> str | None:
        return _validate_optional_public_phone(value)


class UpdateClinicRequest(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=160)
    specialty: str | None = Field(default=None, max_length=120)
    public_phone: str | None = Field(default=None, max_length=30)
    public_instructions: str | None = Field(default=None, max_length=1000)
    address_line: str | None = Field(default=None, max_length=255)
    locality: str | None = Field(default=None, max_length=120)
    city: str | None = Field(default=None, max_length=100)
    state: str | None = Field(default=None, max_length=100)
    postal_code: str | None = Field(default=None, max_length=20)
    timezone: str | None = Field(default=None, max_length=64)

    @field_validator("public_phone")
    @classmethod
    def validate_public_phone(cls, value: str | None) -> str | None:
        return _validate_optional_public_phone(value)


class UpdateClinicSettingsRequest(BaseModel):
    require_booking_approval: bool | None = None
    allow_walk_ins: bool | None = None
    token_prefix: str | None = Field(default=None, max_length=10)
    public_tracking_enabled: bool | None = None
    auto_start_on_call: bool | None = None
    default_language: str | None = Field(default=None, max_length=10)


class UpdateOperatingHoursRequest(BaseModel):
    hours: list[OperatingHourItem] = Field(min_length=1, max_length=21)


def _normalize_optional_indian_phone_e164(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    if INDIAN_MOBILE_PATTERN.fullmatch(cleaned):
        return f"+91{cleaned}"
    if re.fullmatch(r"^\+91[6-9]\d{9}$", cleaned):
        return cleaned
    raise ValueError("Mobile number must be a valid 10-digit Indian mobile number starting with 6-9.")


class InviteStaffRequest(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    email: EmailStr | None = None
    phone_e164: str | None = Field(default=None, max_length=20)
    role: str = Field(pattern="^(doctor|receptionist|clinic_admin)$")
    permission_bundle: str | None = Field(default="basic", pattern="^(basic|queue_operator)$")

    @field_validator("phone_e164")
    @classmethod
    def validate_phone(cls, value: str | None) -> str | None:
        return _normalize_optional_indian_phone_e164(value)


class AcceptInvitationRequest(BaseModel):
    token: str = Field(min_length=16, max_length=200)


class ActivateInvitationRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=8, max_length=128)
    phone_e164: str | None = Field(default=None, max_length=20)

    @field_validator("phone_e164")
    @classmethod
    def validate_phone(cls, value: str | None) -> str | None:
        return _normalize_optional_indian_phone_e164(value)


class UpdateMembershipRequest(BaseModel):
    role: str | None = Field(default=None, pattern="^(doctor|receptionist|clinic_admin)$")
    status: str | None = Field(default=None, pattern="^(active|suspended|revoked)$")
    permission_bundle: str | None = Field(default=None, pattern="^(basic|queue_operator)$")


class ClinicSettingsSchema(BaseModel):
    clinic_id: uuid.UUID
    booking_mode: str
    require_booking_approval: bool
    allow_walk_ins: bool
    token_prefix: str
    public_tracking_enabled: bool
    auto_start_on_call: bool
    default_language: str


class ClinicProfileSchema(BaseModel):
    id: uuid.UUID
    name: str
    slug: str
    specialty: str | None
    public_phone: str | None
    public_instructions: str | None
    owner_user_id: uuid.UUID
    address_line: str | None
    locality: str | None
    city: str | None
    state: str | None
    postal_code: str | None
    country_code: str
    timezone: str
    status: str
    created_at: datetime
    settings: ClinicSettingsSchema | None = None
    operating_hours: list[OperatingHourItem] = []
