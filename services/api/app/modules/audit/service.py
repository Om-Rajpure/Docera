import uuid
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import hash_ip
from app.modules.audit.models import AuditLog


async def record_audit(
    db: AsyncSession,
    *,
    clinic_id: uuid.UUID | None,
    actor_user_id: uuid.UUID | None,
    actor_type: str = "user",
    action: str,
    resource_type: str,
    resource_id: uuid.UUID,
    before_data: dict[str, Any] | None = None,
    after_data: dict[str, Any] | None = None,
    ip_address: str | None = None,
) -> AuditLog:
    entry = AuditLog(
        clinic_id=clinic_id,
        actor_user_id=actor_user_id,
        actor_type=actor_type,
        action=action,
        resource_type=resource_type,
        resource_id=resource_id,
        before_data=before_data,
        after_data=after_data,
        ip_hash=hash_ip(ip_address),
    )
    db.add(entry)
    return entry
