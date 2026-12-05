import uuid

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_platform_admin
from app.core.responses import ok_response
from app.db.session import get_db_session
from app.modules.administration.models import FeatureFlag, SupportTicket
from app.modules.administration.service import (
    admin_change_clinic_status,
    admin_change_user_status,
    admin_create_ticket,
    admin_get_clinic_detail,
    admin_grant_scoped_support_access,
    admin_list_audit_logs,
    admin_list_clinics,
    admin_list_users,
    admin_upsert_feature_flag,
    get_platform_overview,
)
from app.modules.identity.models import PlatformAdminMembership, User

router = APIRouter(prefix="/admin", tags=["OS7 Platform Administration"])


class AdminStatusActionRequest(BaseModel):
    status: str = Field(pattern="^(published|paused|suspended|archived|active)$")
    reason: str = Field(min_length=3, max_length=300)


class CreateTicketRequest(BaseModel):
    clinic_id: uuid.UUID | None = None
    requester_ref: str = Field(min_length=2, max_length=120)
    category: str = Field(min_length=2, max_length=40)
    severity: str = Field(default="medium", pattern="^(low|medium|high|critical)$")
    summary: str = Field(min_length=3, max_length=300)
    notes: str | None = None


class GrantAccessRequest(BaseModel):
    clinic_id: uuid.UUID
    reason: str = Field(min_length=3, max_length=300)
    ttl_minutes: int = Field(default=60, ge=5, le=240)


class FeatureFlagRequest(BaseModel):
    key: str = Field(min_length=2, max_length=80)
    enabled: bool
    owner_label: str = Field(default="platform", max_length=120)


@router.get("/overview")
async def admin_overview(
    _admin: tuple[User, PlatformAdminMembership] = Depends(require_platform_admin()),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    return ok_response(await get_platform_overview(db))


@router.get("/clinics")
async def admin_clinics(
    query: str | None = Query(default=None),
    status: str | None = Query(default=None),
    _admin: tuple[User, PlatformAdminMembership] = Depends(require_platform_admin()),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    return ok_response(await admin_list_clinics(db, query=query, status=status))


@router.get("/clinics/{clinic_id}")
async def admin_clinic_detail(
    clinic_id: uuid.UUID,
    _admin: tuple[User, PlatformAdminMembership] = Depends(require_platform_admin()),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    return ok_response(await admin_get_clinic_detail(db, clinic_id))


@router.post("/clinics/{clinic_id}/status")
async def admin_update_clinic_status(
    clinic_id: uuid.UUID,
    payload: AdminStatusActionRequest,
    admin: tuple[User, PlatformAdminMembership] = Depends(require_platform_admin(("super_admin", "ops_admin"))),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    actor, _ = admin
    return ok_response(
        await admin_change_clinic_status(
            db, clinic_id=clinic_id, actor=actor, new_status=payload.status, reason=payload.reason
        )
    )


@router.get("/users")
async def admin_users(
    query: str | None = Query(default=None),
    _admin: tuple[User, PlatformAdminMembership] = Depends(require_platform_admin()),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    return ok_response(await admin_list_users(db, query=query))


@router.post("/users/{user_id}/status")
async def admin_update_user_status(
    user_id: uuid.UUID,
    payload: AdminStatusActionRequest,
    admin: tuple[User, PlatformAdminMembership] = Depends(require_platform_admin(("super_admin", "ops_admin"))),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    actor, _ = admin
    return ok_response(
        await admin_change_user_status(
            db, target_user_id=user_id, actor=actor, new_status=payload.status, reason=payload.reason
        )
    )


@router.get("/tickets")
async def admin_tickets(
    _admin: tuple[User, PlatformAdminMembership] = Depends(require_platform_admin()),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    rows = (
        (await db.execute(select(SupportTicket).order_by(SupportTicket.created_at.desc()).limit(100))).scalars().all()
    )
    return ok_response(
        [
            {
                "id": str(t.id),
                "ticket_code": t.ticket_code,
                "clinic_id": str(t.clinic_id) if t.clinic_id else None,
                "requester_ref": t.requester_ref,
                "category": t.category,
                "severity": t.severity,
                "summary": t.summary,
                "status": t.status,
                "created_at": t.created_at.isoformat(),
            }
            for t in rows
        ]
    )


@router.post("/tickets", status_code=201)
async def admin_new_ticket(
    payload: CreateTicketRequest,
    admin: tuple[User, PlatformAdminMembership] = Depends(
        require_platform_admin(("super_admin", "ops_admin", "support_agent"))
    ),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    actor, _ = admin
    return ok_response(
        await admin_create_ticket(
            db,
            actor=actor,
            clinic_id=payload.clinic_id,
            requester_ref=payload.requester_ref,
            category=payload.category,
            severity=payload.severity,
            summary=payload.summary,
            notes=payload.notes,
        )
    )


@router.post("/tickets/{ticket_id}/access-grants", status_code=201)
async def admin_grant_access(
    ticket_id: uuid.UUID,
    payload: GrantAccessRequest,
    admin: tuple[User, PlatformAdminMembership] = Depends(require_platform_admin(("super_admin", "ops_admin"))),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    actor, _ = admin
    return ok_response(
        await admin_grant_scoped_support_access(
            db,
            ticket_id=ticket_id,
            clinic_id=payload.clinic_id,
            actor=actor,
            reason=payload.reason,
            ttl_minutes=payload.ttl_minutes,
        )
    )


@router.get("/audit-logs")
async def admin_audit_logs(
    limit: int = Query(default=100, ge=1, le=200),
    _admin: tuple[User, PlatformAdminMembership] = Depends(require_platform_admin()),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    return ok_response(await admin_list_audit_logs(db, limit=limit))


@router.get("/feature-flags")
async def admin_feature_flags(
    _admin: tuple[User, PlatformAdminMembership] = Depends(require_platform_admin()),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    flags = (await db.execute(select(FeatureFlag).order_by(FeatureFlag.key.asc()))).scalars().all()
    return ok_response(
        [{"id": str(f.id), "key": f.key, "enabled": f.enabled, "owner_label": f.owner_label} for f in flags]
    )


@router.put("/feature-flags")
async def admin_set_feature_flag(
    payload: FeatureFlagRequest,
    admin: tuple[User, PlatformAdminMembership] = Depends(require_platform_admin(("super_admin",))),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    actor, _ = admin
    return ok_response(
        await admin_upsert_feature_flag(
            db, actor=actor, key=payload.key, enabled=payload.enabled, owner_label=payload.owner_label
        )
    )
