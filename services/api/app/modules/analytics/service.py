import hashlib
import uuid
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.modules.analytics.models import AnalyticsEvent

_PII_FORBIDDEN_KEYS = {"name", "display_name", "phone", "phone_e164", "email", "tracking_token", "token", "message"}


def _pseudonymize(raw_id: uuid.UUID | None) -> str | None:
    if raw_id is None:
        return None
    pepper = get_settings().tracking_token_pepper
    return hashlib.sha256(f"{pepper}:{raw_id}".encode()).hexdigest()[:32]


async def record_analytics_event(
    db: AsyncSession,
    *,
    event_name: str,
    clinic_id: uuid.UUID | None = None,
    actor_user_id: uuid.UUID | None = None,
    properties: dict[str, Any] | None = None,
) -> AnalyticsEvent:
    safe_props = {k: v for k, v in (properties or {}).items() if k.lower() not in _PII_FORBIDDEN_KEYS}
    evt = AnalyticsEvent(
        event_id=f"evt_{uuid.uuid4().hex}",
        schema_version=1,
        event_name=event_name,
        clinic_id_hash=_pseudonymize(clinic_id),
        actor_id_hash=_pseudonymize(actor_user_id),
        properties=safe_props,
    )
    db.add(evt)
    return evt
