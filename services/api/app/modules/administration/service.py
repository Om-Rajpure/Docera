import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError
from app.core.redis_client import check_redis_health
from app.db.session import check_db_health
from app.modules.administration.models import (
    FeatureFlag,
    PlatformIncident,
    SupportAccessGrant,
    SupportTicket,
)
from app.modules.audit.models import AuditLog
from app.modules.audit.service import record_audit
from app.modules.bookings.models import BookingRequest
from app.modules.clinics.models import Clinic, ClinicMembership
from app.modules.identity.models import AuthSession, PlatformAdminMembership, User
from app.modules.notifications.models import NotificationMessage, OutboxEvent
from app.modules.queue_engine.models import QueueEntry, QueueSession


async def get_platform_overview(db: AsyncSession) -> dict:
    total_clinics = (await db.execute(select(func.count(Clinic.id)))).scalar_one()
    published_clinics = (
        await db.execute(select(func.count(Clinic.id)).where(Clinic.status == "published"))
    ).scalar_one()
    total_users = (await db.execute(select(func.count(User.id)))).scalar_one()
    total_sessions = (await db.execute(select(func.count(QueueSession.id)))).scalar_one()
    active_sessions = (
        await db.execute(select(func.count(QueueSession.id)).where(QueueSession.status.in_(("open", "paused"))))
    ).scalar_one()
    total_entries = (await db.execute(select(func.count(QueueEntry.id)))).scalar_one()
    completed_entries = (
        await db.execute(select(func.count(QueueEntry.id)).where(QueueEntry.status == "completed"))
    ).scalar_one()
    total_bookings = (await db.execute(select(func.count(BookingRequest.id)))).scalar_one()
    accepted_bookings = (
        await db.execute(select(func.count(BookingRequest.id)).where(BookingRequest.status == "accepted"))
    ).scalar_one()
    failed_notifications = (
        await db.execute(select(func.count(NotificationMessage.id)).where(NotificationMessage.status == "failed"))
    ).scalar_one()
    queued_notifications = (
        await db.execute(select(func.count(NotificationMessage.id)).where(NotificationMessage.status == "queued"))
    ).scalar_one()
    unpublished_outbox = (
        await db.execute(select(func.count(OutboxEvent.id)).where(OutboxEvent.published_at.is_(None)))
    ).scalar_one()
    open_tickets = (
        await db.execute(
            select(func.count(SupportTicket.id)).where(SupportTicket.status.notin_(("resolved", "closed")))
        )
    ).scalar_one()
    open_incidents = (
        await db.execute(select(func.count(PlatformIncident.id)).where(PlatformIncident.status != "resolved"))
    ).scalar_one()

    db_ok = await check_db_health()
    redis_ok = await check_redis_health()

    return {
        "clinics": {"total": int(total_clinics), "published": int(published_clinics)},
        "users": {"total": int(total_users)},
        "queue": {
            "total_sessions": int(total_sessions),
            "active_sessions": int(active_sessions),
            "total_entries": int(total_entries),
            "completed_entries": int(completed_entries),
        },
        "bookings": {"total": int(total_bookings), "accepted": int(accepted_bookings)},
        "notifications": {"queued": int(queued_notifications), "failed": int(failed_notifications)},
        "outbox_pending": int(unpublished_outbox),
        "support": {"open_tickets": int(open_tickets), "open_incidents": int(open_incidents)},
        "health": {"postgres": "up" if db_ok else "down", "redis": "up" if redis_ok else "down"},
    }


async def admin_list_clinics(db: AsyncSession, *, query: str | None = None, status: str | None = None) -> list[dict]:
    stmt = select(Clinic).order_by(Clinic.created_at.desc()).limit(100)
    if status:
        stmt = stmt.where(Clinic.status == status)
    if query:
        like = f"%{query.strip()}%"
        stmt = stmt.where((Clinic.name.ilike(like)) | (Clinic.slug.ilike(like)))
    clinics = (await db.execute(stmt)).scalars().all()
    return [
        {
            "id": str(c.id),
            "name": c.name,
            "slug": c.slug,
            "city": c.city,
            "timezone": c.timezone,
            "status": c.status,
            "created_at": c.created_at.isoformat(),
        }
        for c in clinics
    ]


async def admin_get_clinic_detail(db: AsyncSession, clinic_id: uuid.UUID) -> dict:
    clinic = (await db.execute(select(Clinic).where(Clinic.id == clinic_id))).scalar_one_or_none()
    if not clinic:
        raise AppError("CLINIC_NOT_FOUND", "Clinic not found.", status_code=404)

    members = (
        await db.execute(
            select(ClinicMembership, User)
            .join(User, User.id == ClinicMembership.user_id)
            .where(ClinicMembership.clinic_id == clinic.id)
        )
    ).all()
    session_count = (
        await db.execute(select(func.count(QueueSession.id)).where(QueueSession.clinic_id == clinic.id))
    ).scalar_one()
    entry_count = (
        await db.execute(select(func.count(QueueEntry.id)).where(QueueEntry.clinic_id == clinic.id))
    ).scalar_one()

    return {
        "id": str(clinic.id),
        "name": clinic.name,
        "slug": clinic.slug,
        "specialty": clinic.specialty,
        "city": clinic.city,
        "timezone": clinic.timezone,
        "status": clinic.status,
        "created_at": clinic.created_at.isoformat(),
        "aggregate_usage": {"sessions": int(session_count), "queue_entries": int(entry_count)},
        "memberships": [
            {
                "membership_id": str(m.id),
                "user_id": str(u.id),
                "full_name": u.full_name,
                "role": m.role,
                "status": m.status,
            }
            for m, u in members
        ],
    }


async def admin_change_clinic_status(
    db: AsyncSession,
    *,
    clinic_id: uuid.UUID,
    actor: User,
    new_status: str,
    reason: str,
) -> dict:
    clinic = (await db.execute(select(Clinic).where(Clinic.id == clinic_id))).scalar_one_or_none()
    if not clinic:
        raise AppError("CLINIC_NOT_FOUND", "Clinic not found.", status_code=404)
    prev = clinic.status
    clinic.status = new_status
    await record_audit(
        db,
        clinic_id=clinic.id,
        actor_user_id=actor.id,
        action=f"admin.clinic.{new_status}",
        resource_type="clinic",
        resource_id=clinic.id,
        before_data={"status": prev},
        after_data={"status": new_status, "reason": reason},
    )
    await db.commit()
    return {"id": str(clinic.id), "status": clinic.status}


async def admin_list_users(db: AsyncSession, *, query: str | None = None) -> list[dict]:
    stmt = select(User).order_by(User.created_at.desc()).limit(100)
    if query:
        like = f"%{query.strip()}%"
        stmt = stmt.where((User.full_name.ilike(like)) | (User.email.ilike(like)))
    users = (await db.execute(stmt)).scalars().all()
    result = []
    for u in users:
        admin_row = (
            await db.execute(
                select(PlatformAdminMembership).where(
                    PlatformAdminMembership.user_id == u.id, PlatformAdminMembership.status == "active"
                )
            )
        ).scalar_one_or_none()
        masked_email = None
        if u.email and "@" in u.email:
            local, dom = u.email.split("@", 1)
            masked_email = f"{local[:2]}***@{dom}"
        result.append(
            {
                "id": str(u.id),
                "full_name": u.full_name,
                "email_masked": masked_email,
                "status": u.status,
                "platform_role": admin_row.platform_role if admin_row else None,
                "created_at": u.created_at.isoformat(),
            }
        )
    return result


async def admin_change_user_status(
    db: AsyncSession,
    *,
    target_user_id: uuid.UUID,
    actor: User,
    new_status: str,
    reason: str,
) -> dict:
    user = (await db.execute(select(User).where(User.id == target_user_id))).scalar_one_or_none()
    if not user:
        raise AppError("USER_NOT_FOUND", "User not found.", status_code=404)
    if user.id == actor.id and new_status == "suspended":
        raise AppError("CANNOT_SUSPEND_SELF", "You cannot suspend your own account.", status_code=409)

    prev = user.status
    user.status = new_status
    if new_status == "suspended":
        sessions = (
            (
                await db.execute(
                    select(AuthSession).where(AuthSession.user_id == user.id, AuthSession.revoked_at.is_(None))
                )
            )
            .scalars()
            .all()
        )
        now = datetime.now(UTC)
        for s in sessions:
            s.revoked_at = now

    await record_audit(
        db,
        clinic_id=None,
        actor_user_id=actor.id,
        action=f"admin.user.{new_status}",
        resource_type="user",
        resource_id=user.id,
        before_data={"status": prev},
        after_data={"status": new_status, "reason": reason},
    )
    await db.commit()
    return {"id": str(user.id), "status": user.status}


async def admin_create_ticket(
    db: AsyncSession,
    *,
    actor: User,
    clinic_id: uuid.UUID | None,
    requester_ref: str,
    category: str,
    severity: str,
    summary: str,
    notes: str | None,
) -> dict:
    code = f"TKT-{uuid.uuid4().hex[:6].upper()}"
    ticket = SupportTicket(
        ticket_code=code,
        clinic_id=clinic_id,
        requester_ref=requester_ref,
        category=category,
        severity=severity,
        summary=summary,
        notes=notes,
        status="new",
        assignee_user_id=actor.id,
    )
    db.add(ticket)
    await db.flush()
    await record_audit(
        db,
        clinic_id=clinic_id,
        actor_user_id=actor.id,
        action="admin.ticket.created",
        resource_type="support_ticket",
        resource_id=ticket.id,
        after_data={"ticket_code": code, "category": category, "severity": severity},
    )
    await db.commit()
    return {
        "id": str(ticket.id),
        "ticket_code": ticket.ticket_code,
        "status": ticket.status,
        "severity": ticket.severity,
        "category": ticket.category,
        "summary": ticket.summary,
    }


async def admin_grant_scoped_support_access(
    db: AsyncSession,
    *,
    ticket_id: uuid.UUID,
    clinic_id: uuid.UUID,
    actor: User,
    reason: str,
    ttl_minutes: int = 60,
) -> dict:
    now = datetime.now(UTC)
    grant = SupportAccessGrant(
        ticket_id=ticket_id,
        actor_user_id=actor.id,
        clinic_id=clinic_id,
        scope="read_metadata",
        reason=reason,
        approved_by_user_id=actor.id,
        expires_at=now + timedelta(minutes=ttl_minutes),
    )
    db.add(grant)
    await db.flush()
    await record_audit(
        db,
        clinic_id=clinic_id,
        actor_user_id=actor.id,
        action="admin.support_access.granted",
        resource_type="support_access_grant",
        resource_id=grant.id,
        after_data={"ticket_id": str(ticket_id), "scope": grant.scope, "reason": reason},
    )
    await db.commit()
    return {"grant_id": str(grant.id), "expires_at": grant.expires_at.isoformat()}


async def admin_list_audit_logs(db: AsyncSession, limit: int = 100) -> list[dict]:
    rows = (await db.execute(select(AuditLog).order_by(AuditLog.created_at.desc()).limit(limit))).scalars().all()
    return [
        {
            "id": str(r.id),
            "clinic_id": str(r.clinic_id) if r.clinic_id else None,
            "actor_user_id": str(r.actor_user_id) if r.actor_user_id else None,
            "actor_type": r.actor_type,
            "action": r.action,
            "resource_type": r.resource_type,
            "resource_id": str(r.resource_id),
            "after_data": r.after_data,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]


async def admin_upsert_feature_flag(
    db: AsyncSession,
    *,
    actor: User,
    key: str,
    enabled: bool,
    owner_label: str = "platform",
) -> dict:
    flag = (await db.execute(select(FeatureFlag).where(FeatureFlag.key == key))).scalar_one_or_none()
    if flag:
        flag.enabled = enabled
        flag.owner_label = owner_label
    else:
        flag = FeatureFlag(key=key, enabled=enabled, owner_label=owner_label)
        db.add(flag)
        await db.flush()

    await record_audit(
        db,
        clinic_id=None,
        actor_user_id=actor.id,
        action="admin.feature_flag.updated",
        resource_type="feature_flag",
        resource_id=flag.id,
        after_data={"key": key, "enabled": enabled},
    )
    await db.commit()
    return {"id": str(flag.id), "key": flag.key, "enabled": flag.enabled, "owner_label": flag.owner_label}
