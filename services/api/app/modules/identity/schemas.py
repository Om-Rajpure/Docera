import uuid
from datetime import datetime

from pydantic import BaseModel, EmailStr, Field


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    phone_e164: str | None = Field(default=None, max_length=20)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class RefreshRequest(BaseModel):
    refresh_token: str | None = None


class PasswordResetRequest(BaseModel):
    email: EmailStr


class PasswordResetConfirmRequest(BaseModel):
    token: str = Field(min_length=16, max_length=200)
    new_password: str = Field(min_length=8, max_length=128)


class EmailVerifyConfirmRequest(BaseModel):
    token: str = Field(min_length=16, max_length=200)


class RegisterDeviceRequest(BaseModel):
    platform: str = Field(pattern="^(android|ios)$")
    push_token: str = Field(min_length=10, max_length=512)
    device_label: str | None = Field(default=None, max_length=120)


class ClinicMembershipSummarySchema(BaseModel):
    membership_id: uuid.UUID
    clinic_id: uuid.UUID
    clinic_name: str
    clinic_slug: str
    clinic_status: str
    role: str
    status: str
    permissions: list[str]


class UserProfileSchema(BaseModel):
    id: uuid.UUID
    full_name: str
    email: str | None
    phone_e164: str | None
    status: str
    email_verified_at: datetime | None
    platform_role: str | None
    memberships: list[ClinicMembershipSummarySchema]


class AuthTokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserProfileSchema
