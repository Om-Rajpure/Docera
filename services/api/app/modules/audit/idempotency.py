import hashlib
import json
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError
from app.modules.audit.models import IdempotencyRecord


def compute_request_hash(payload: Any) -> bytes:
    serialized = json.dumps(payload, sort_keys=True, default=str, separators=(",", ":"))
    return hashlib.sha256(serialized.encode("utf-8")).digest()


async def check_idempotency(
    db: AsyncSession,
    *,
    scope_key: str,
    idempotency_key: str | None,
    payload: Any,
) -> tuple[int, dict[str, Any]] | None:
    if not idempotency_key:
        return None
    req_hash = compute_request_hash(payload)
    now = datetime.now(UTC)
    existing = (
        await db.execute(
            select(IdempotencyRecord).where(
                IdempotencyRecord.scope_key == scope_key,
                IdempotencyRecord.idempotency_key == idempotency_key,
            )
        )
    ).scalar_one_or_none()
    if existing and existing.expires_at > now:
        if existing.request_hash != req_hash:
            raise AppError(
                "IDEMPOTENCY_KEY_CONFLICT",
                "Idempotency-Key was reused with a different request payload.",
                status_code=409,
            )
        if existing.response_status is not None and existing.response_body is not None:
            return existing.response_status, existing.response_body
    return None


async def store_idempotency_result(
    db: AsyncSession,
    *,
    scope_key: str,
    idempotency_key: str | None,
    payload: Any,
    status_code: int,
    response_body: dict[str, Any],
    ttl_hours: int = 24,
) -> None:
    if not idempotency_key:
        return
    rec = IdempotencyRecord(
        scope_key=scope_key,
        idempotency_key=idempotency_key,
        request_hash=compute_request_hash(payload),
        response_status=status_code,
        response_body=response_body,
        expires_at=datetime.now(UTC) + timedelta(hours=ttl_hours),
    )
    db.add(rec)
