import uuid
from datetime import date, datetime

from sqlalchemy import Date, DateTime, ForeignKey, Index, String, text
from sqlalchemy.dialects.postgresql import BYTEA, JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, utcnow


class Patient(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "patients"

    clinic_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("clinics.id"), nullable=False)
    display_name: Mapped[str] = mapped_column(String(120), nullable=False)
    phone_e164: Mapped[str | None] = mapped_column(String(20), nullable=True)
    phone_display: Mapped[str | None] = mapped_column(String(30), nullable=True)
    created_via: Mapped[str] = mapped_column(String(20), nullable=False)  # online, qr, walk_in, staff
    archived_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    __table_args__ = (
        Index("ix_patients_clinic_phone", "clinic_id", "phone_e164", postgresql_where=text("phone_e164 IS NOT NULL")),
        Index("ix_patients_clinic_created", "clinic_id", "created_at"),
    )


class PatientContactConsent(UUIDPrimaryKeyMixin, Base):
    __tablename__ = "patient_contact_consents"

    clinic_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("clinics.id"), nullable=False)
    patient_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("patients.id"), nullable=False)
    channel: Mapped[str] = mapped_column(String(20), nullable=False)  # whatsapp, sms, email, push
    purpose: Mapped[str] = mapped_column(String(40), nullable=False)  # service_update, reminder, marketing
    status: Mapped[str] = mapped_column(String(20), nullable=False)  # granted, denied, withdrawn
    captured_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    source: Mapped[str] = mapped_column(String(30), nullable=False)  # booking_form, staff_entry, settings
    evidence: Mapped[dict | None] = mapped_column(JSONB, nullable=True)

    __table_args__ = (Index("ix_patient_consents_patient", "patient_id", "channel", "purpose"),)


class BookingRequest(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "booking_requests"

    clinic_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("clinics.id"), nullable=False)
    patient_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("patients.id"), nullable=False)
    requested_for_date: Mapped[date] = mapped_column(Date, nullable=False)
    source: Mapped[str] = mapped_column(String(20), nullable=False, default="web")  # web, qr
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="pending"
    )  # pending, accepted, rejected, cancelled, expired
    request_token_hash: Mapped[bytes | None] = mapped_column(BYTEA, nullable=True)
    requested_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    reviewed_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=True
    )
    review_note: Mapped[str | None] = mapped_column(String(500), nullable=True)
    queue_entry_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("queue_entries.id"), nullable=True
    )

    __table_args__ = (
        Index("ix_booking_requests_clinic_date_status", "clinic_id", "requested_for_date", "status", "requested_at"),
        Index("ix_booking_requests_patient", "patient_id", "created_at"),
        Index(
            "uq_booking_requests_queue_entry",
            "queue_entry_id",
            unique=True,
            postgresql_where=text("queue_entry_id IS NOT NULL"),
        ),
        Index(
            "uq_booking_requests_token_hash",
            "request_token_hash",
            unique=True,
            postgresql_where=text("request_token_hash IS NOT NULL"),
        ),
    )
