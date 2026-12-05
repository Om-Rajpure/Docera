import uuid
from datetime import date, datetime

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    SmallInteger,
    String,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, utcnow


class QueueSession(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "queue_sessions"

    clinic_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("clinics.id"), nullable=False)
    service_date: Mapped[date] = mapped_column(Date, nullable=False)
    session_sequence: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="open"
    )  # planned, open, paused, closed, cancelled
    next_token_number: Mapped[int] = mapped_column(BigInteger, nullable=False, default=1)
    queue_version: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    opened_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=True
    )

    __table_args__ = (
        UniqueConstraint("clinic_id", "service_date", "session_sequence", name="uq_queue_sessions_clinic_date_seq"),
        Index(
            "uq_queue_sessions_one_active_per_clinic",
            "clinic_id",
            unique=True,
            postgresql_where=text("status IN ('open', 'paused')"),
        ),
        Index("ix_queue_sessions_clinic_date_status", "clinic_id", "service_date", "status"),
    )


class QueueEntry(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "queue_entries"

    clinic_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("clinics.id"), nullable=False)
    queue_session_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("queue_sessions.id"), nullable=False
    )
    patient_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("patients.id"), nullable=False)
    booking_request_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("booking_requests.id", use_alter=True, name="fk_queue_entries_booking_request_id"),
        nullable=True,
    )
    token_number: Mapped[int] = mapped_column(BigInteger, nullable=False)
    token_label: Mapped[str] = mapped_column(String(30), nullable=False)
    source: Mapped[str] = mapped_column(String(20), nullable=False)  # online, qr, walk_in, staff
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="waiting"
    )  # waiting, called, in_consultation, completed, skipped, cancelled, no_show
    priority: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)
    joined_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    called_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    consultation_started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_status_changed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    status_changed_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=True
    )

    __table_args__ = (
        UniqueConstraint("queue_session_id", "token_number", name="uq_queue_entries_session_token"),
        Index(
            "uq_queue_entries_booking_request",
            "booking_request_id",
            unique=True,
            postgresql_where=text("booking_request_id IS NOT NULL"),
        ),
        CheckConstraint("token_number > 0", name="token_number_positive"),
        CheckConstraint("priority >= 0", name="priority_non_negative"),
        Index("ix_queue_entries_board", "queue_session_id", "status", "priority", "joined_at", "token_number"),
        Index("ix_queue_entries_clinic_created", "clinic_id", "created_at"),
        Index("ix_queue_entries_patient_created", "patient_id", "created_at"),
    )
