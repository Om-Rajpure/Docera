import uuid
from datetime import date, datetime, time

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Index, SmallInteger, String, Text, Time, UniqueConstraint
from sqlalchemy.dialects.postgresql import BYTEA, JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, utcnow


class Clinic(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "clinics"

    name: Mapped[str] = mapped_column(String(160), nullable=False)
    slug: Mapped[str] = mapped_column(String(100), nullable=False, unique=True)
    specialty: Mapped[str | None] = mapped_column(String(120), nullable=True)
    public_phone: Mapped[str | None] = mapped_column(String(30), nullable=True)
    public_instructions: Mapped[str | None] = mapped_column(Text, nullable=True)
    owner_user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    address_line: Mapped[str | None] = mapped_column(String(255), nullable=True)
    locality: Mapped[str | None] = mapped_column(String(120), nullable=True)
    city: Mapped[str | None] = mapped_column(String(100), nullable=True)
    state: Mapped[str | None] = mapped_column(String(100), nullable=True)
    postal_code: Mapped[str | None] = mapped_column(String(20), nullable=True)
    country_code: Mapped[str] = mapped_column(String(2), nullable=False, default="IN")
    timezone: Mapped[str] = mapped_column(String(64), nullable=False, default="Asia/Kolkata")
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="draft"
    )  # draft, published, paused, suspended, archived

    __table_args__ = (
        Index("ix_clinics_owner_user_id", "owner_user_id"),
        Index("ix_clinics_status", "status"),
    )


class ClinicSetting(TimestampMixin, Base):
    __tablename__ = "clinic_settings"

    clinic_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("clinics.id", ondelete="CASCADE"),
        primary_key=True,
    )
    booking_mode: Mapped[str] = mapped_column(String(30), nullable=False, default="same_day_token")
    require_booking_approval: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    allow_walk_ins: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    token_prefix: Mapped[str] = mapped_column(String(10), nullable=False, default="")
    public_tracking_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    auto_start_on_call: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    default_language: Mapped[str] = mapped_column(String(10), nullable=False, default="en")


class ClinicOperatingHour(UUIDPrimaryKeyMixin, Base):
    __tablename__ = "clinic_operating_hours"

    clinic_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("clinics.id", ondelete="CASCADE"), nullable=False
    )
    weekday: Mapped[int] = mapped_column(SmallInteger, nullable=False)  # 0=Mon..6=Sun
    opens_at: Mapped[time | None] = mapped_column(Time, nullable=True)
    closes_at: Mapped[time | None] = mapped_column(Time, nullable=True)
    is_closed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    __table_args__ = (Index("ix_clinic_operating_hours_clinic_weekday", "clinic_id", "weekday"),)


class ClinicScheduleException(UUIDPrimaryKeyMixin, Base):
    __tablename__ = "clinic_schedule_exceptions"

    clinic_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("clinics.id", ondelete="CASCADE"), nullable=False
    )
    service_date: Mapped[date] = mapped_column(Date, nullable=False)
    is_closed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    opens_at: Mapped[time | None] = mapped_column(Time, nullable=True)
    closes_at: Mapped[time | None] = mapped_column(Time, nullable=True)
    reason: Mapped[str | None] = mapped_column(String(200), nullable=True)

    __table_args__ = (UniqueConstraint("clinic_id", "service_date", name="uq_clinic_schedule_exception_date"),)


class ClinicMembership(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "clinic_memberships"

    clinic_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("clinics.id", ondelete="CASCADE"), nullable=False
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    role: Mapped[str] = mapped_column(String(30), nullable=False)  # owner, doctor, receptionist, clinic_admin
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="active"
    )  # invited, active, suspended, revoked
    permission_overrides: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    invited_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=True
    )
    joined_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    __table_args__ = (
        UniqueConstraint("clinic_id", "user_id", name="uq_clinic_membership_clinic_user"),
        Index("ix_clinic_memberships_user_id", "user_id"),
    )


class ClinicInvitation(UUIDPrimaryKeyMixin, Base):
    __tablename__ = "clinic_invitations"

    clinic_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("clinics.id", ondelete="CASCADE"), nullable=False
    )
    full_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    phone_e164: Mapped[str | None] = mapped_column(String(20), nullable=True)
    role: Mapped[str] = mapped_column(String(30), nullable=False)
    permission_overrides: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    token_hash: Mapped[bytes] = mapped_column(BYTEA, nullable=False)
    invited_by_user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="pending"
    )  # pending, accepted, expired, revoked
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    __table_args__ = (
        Index("uq_clinic_invitations_token_hash", "token_hash", unique=True),
        Index("ix_clinic_invitations_clinic_status", "clinic_id", "status"),
    )
