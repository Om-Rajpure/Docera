import uuid

from fastapi import APIRouter, Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import ClinicAuthContext, get_current_user, require_clinic_permission
from app.core.responses import ok_response
from app.db.session import get_db_session
from app.modules.clinics.schemas import (
    AcceptInvitationRequest,
    CreateClinicRequest,
    InviteStaffRequest,
    UpdateClinicRequest,
    UpdateClinicSettingsRequest,
    UpdateMembershipRequest,
    UpdateOperatingHoursRequest,
)
from app.modules.clinics.service import (
    accept_staff_invitation,
    build_clinic_profile,
    build_clinic_qr_payload,
    create_clinic,
    create_staff_invitation,
    list_clinic_invitations,
    list_clinic_members,
    list_user_clinics,
    replace_operating_hours,
    resend_staff_invitation,
    revoke_staff_invitation,
    set_clinic_status,
    update_clinic,
    update_clinic_membership,
    update_clinic_settings,
)
from app.modules.identity.models import User

router = APIRouter(tags=["Clinics & Staff"])


@router.get("/clinics")
async def get_clinics(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    clinics = await list_user_clinics(db, user)
    return ok_response([c.model_dump(mode="json") for c in clinics])


@router.post("/clinics", status_code=201)
async def create_new_clinic(
    payload: CreateClinicRequest,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    client_ip = request.client.host if request.client else None
    clinic = await create_clinic(db, owner=user, payload=payload, ip_address=client_ip)
    return ok_response(clinic.model_dump(mode="json"))


@router.get("/clinics/{clinic_id}")
async def get_clinic(
    ctx: ClinicAuthContext = Depends(require_clinic_permission("clinic.profile.read")),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    profile = await build_clinic_profile(db, ctx.clinic)
    return ok_response(profile.model_dump(mode="json"))


@router.patch("/clinics/{clinic_id}")
async def patch_clinic(
    payload: UpdateClinicRequest,
    request: Request,
    ctx: ClinicAuthContext = Depends(require_clinic_permission("clinic.profile.update")),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    client_ip = request.client.host if request.client else None
    profile = await update_clinic(db, clinic=ctx.clinic, actor=ctx.user, payload=payload, ip_address=client_ip)
    return ok_response(profile.model_dump(mode="json"))


@router.post("/clinics/{clinic_id}/publish")
async def publish_clinic(
    request: Request,
    ctx: ClinicAuthContext = Depends(require_clinic_permission("clinic.profile.update")),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    client_ip = request.client.host if request.client else None
    profile = await set_clinic_status(
        db, clinic=ctx.clinic, actor=ctx.user, new_status="published", ip_address=client_ip
    )
    return ok_response(profile.model_dump(mode="json"))


@router.post("/clinics/{clinic_id}/pause")
async def pause_clinic(
    request: Request,
    ctx: ClinicAuthContext = Depends(require_clinic_permission("clinic.profile.update")),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    client_ip = request.client.host if request.client else None
    profile = await set_clinic_status(db, clinic=ctx.clinic, actor=ctx.user, new_status="paused", ip_address=client_ip)
    return ok_response(profile.model_dump(mode="json"))


@router.get("/clinics/{clinic_id}/settings")
async def get_clinic_settings(
    ctx: ClinicAuthContext = Depends(require_clinic_permission("clinic.profile.read")),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    profile = await build_clinic_profile(db, ctx.clinic)
    return ok_response(profile.settings.model_dump(mode="json") if profile.settings else {})


@router.patch("/clinics/{clinic_id}/settings")
async def patch_clinic_settings(
    payload: UpdateClinicSettingsRequest,
    request: Request,
    ctx: ClinicAuthContext = Depends(require_clinic_permission("clinic.settings.manage")),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    client_ip = request.client.host if request.client else None
    updated = await update_clinic_settings(db, clinic=ctx.clinic, actor=ctx.user, payload=payload, ip_address=client_ip)
    return ok_response(updated.model_dump(mode="json"))


@router.put("/clinics/{clinic_id}/operating-hours")
async def put_operating_hours(
    payload: UpdateOperatingHoursRequest,
    ctx: ClinicAuthContext = Depends(require_clinic_permission("clinic.settings.manage")),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    hours = await replace_operating_hours(db, clinic=ctx.clinic, actor=ctx.user, hours=payload.hours)
    return ok_response([h.model_dump(mode="json") for h in hours])


@router.get("/clinics/{clinic_id}/qr")
async def get_clinic_qr(
    ctx: ClinicAuthContext = Depends(require_clinic_permission("clinic.profile.read")),
) -> dict:
    return ok_response(build_clinic_qr_payload(ctx.clinic))


@router.get("/clinics/{clinic_id}/members")
async def get_members(
    ctx: ClinicAuthContext = Depends(require_clinic_permission("clinic.members.read")),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    members = await list_clinic_members(db, ctx.clinic.id)
    return ok_response(members)


@router.get("/clinics/{clinic_id}/invitations")
async def get_invitations(
    ctx: ClinicAuthContext = Depends(require_clinic_permission("clinic.members.read")),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    items = await list_clinic_invitations(db, ctx.clinic.id)
    return ok_response(items)


@router.post("/clinics/{clinic_id}/invitations", status_code=201)
async def post_invitation(
    payload: InviteStaffRequest,
    ctx: ClinicAuthContext = Depends(require_clinic_permission("clinic.members.invite")),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    result = await create_staff_invitation(
        db,
        clinic=ctx.clinic,
        actor=ctx.user,
        full_name=payload.full_name,
        email=payload.email,
        phone_e164=payload.phone_e164,
        role=payload.role,
        permission_bundle=payload.permission_bundle,
    )
    return ok_response(result)


@router.post("/clinics/{clinic_id}/invitations/{invitation_id}/resend")
async def post_resend_invitation(
    invitation_id: uuid.UUID,
    ctx: ClinicAuthContext = Depends(require_clinic_permission("clinic.members.invite")),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    result = await resend_staff_invitation(
        db,
        clinic=ctx.clinic,
        actor=ctx.user,
        invitation_id=invitation_id,
    )
    return ok_response(result)


@router.post("/clinics/{clinic_id}/invitations/{invitation_id}/revoke")
async def post_revoke_invitation(
    invitation_id: uuid.UUID,
    ctx: ClinicAuthContext = Depends(require_clinic_permission("clinic.members.revoke")),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    result = await revoke_staff_invitation(
        db,
        clinic=ctx.clinic,
        actor=ctx.user,
        invitation_id=invitation_id,
    )
    return ok_response(result)


@router.post("/invitations/accept")
async def post_accept_invitation(
    payload: AcceptInvitationRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    result = await accept_staff_invitation(db, user=user, raw_token=payload.token)
    return ok_response(result)


@router.patch("/clinics/{clinic_id}/members/{membership_id}")
async def patch_member(
    membership_id: uuid.UUID,
    payload: UpdateMembershipRequest,
    ctx: ClinicAuthContext = Depends(require_clinic_permission("clinic.members.role_update")),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    result = await update_clinic_membership(
        db,
        clinic=ctx.clinic,
        actor=ctx.user,
        membership_id=membership_id,
        role=payload.role,
        status=payload.status,
        permission_bundle=payload.permission_bundle,
    )
    return ok_response(result)


@router.delete("/clinics/{clinic_id}/members/{membership_id}")
async def delete_member(
    membership_id: uuid.UUID,
    ctx: ClinicAuthContext = Depends(require_clinic_permission("clinic.members.revoke")),
    db: AsyncSession = Depends(get_db_session),
) -> dict:
    result = await update_clinic_membership(
        db,
        clinic=ctx.clinic,
        actor=ctx.user,
        membership_id=membership_id,
        role=None,
        status="revoked",
        permission_bundle=None,
    )
    return ok_response(result)
