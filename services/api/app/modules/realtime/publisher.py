import asyncio
import json
import logging
import uuid
from collections import defaultdict
from datetime import UTC, datetime
from typing import Any

from fastapi import WebSocket

from app.core.redis_client import get_redis

logger = logging.getLogger(__name__)


class RealtimeHub:
    """Manages WebSocket connections per session and tracking token, backed by Redis Pub/Sub."""

    def __init__(self) -> None:
        self._session_sockets: dict[str, set[WebSocket]] = defaultdict(set)
        self._track_sockets: dict[str, set[WebSocket]] = defaultdict(set)
        self._lock = asyncio.Lock()

    async def register_session(self, session_id: uuid.UUID, ws: WebSocket) -> None:
        async with self._lock:
            self._session_sockets[str(session_id)].add(ws)

    async def unregister_session(self, session_id: uuid.UUID, ws: WebSocket) -> None:
        async with self._lock:
            self._session_sockets[str(session_id)].discard(ws)

    async def register_track(self, queue_entry_id: uuid.UUID, ws: WebSocket) -> None:
        async with self._lock:
            self._track_sockets[str(queue_entry_id)].add(ws)

    async def unregister_track(self, queue_entry_id: uuid.UUID, ws: WebSocket) -> None:
        async with self._lock:
            self._track_sockets[str(queue_entry_id)].discard(ws)

    async def publish_session_event(
        self,
        session_id: uuid.UUID,
        *,
        event: str,
        queue_version: int,
        data: dict[str, Any] | None = None,
    ) -> None:
        envelope = {
            "event": event,
            "event_id": str(uuid.uuid4()),
            "queue_version": queue_version,
            "occurred_at": datetime.now(UTC).isoformat(),
            "data": data or {},
        }
        payload_str = json.dumps(envelope)

        # Deliver directly to local connected sockets
        async with self._lock:
            sockets = list(self._session_sockets.get(str(session_id), set()))
        for ws in sockets:
            try:
                await ws.send_text(payload_str)
            except Exception:
                await self.unregister_session(session_id, ws)

        # Also fan out to Redis Pub/Sub for multi-worker deployments
        try:
            redis = get_redis()
            await redis.publish(f"docera:ws:session:{session_id}", payload_str)
        except Exception as exc:
            logger.debug("Redis publish skipped", extra={"extra_fields": {"error": str(exc)}})

    async def publish_track_event(
        self,
        queue_entry_id: uuid.UUID,
        *,
        event: str,
        queue_version: int,
        data: dict[str, Any] | None = None,
    ) -> None:
        envelope = {
            "event": event,
            "event_id": str(uuid.uuid4()),
            "queue_version": queue_version,
            "occurred_at": datetime.now(UTC).isoformat(),
            "data": data or {},
        }
        payload_str = json.dumps(envelope)

        async with self._lock:
            sockets = list(self._track_sockets.get(str(queue_entry_id), set()))
        for ws in sockets:
            try:
                await ws.send_text(payload_str)
            except Exception:
                await self.unregister_track(queue_entry_id, ws)

        try:
            redis = get_redis()
            await redis.publish(f"docera:ws:track:{queue_entry_id}", payload_str)
        except Exception:
            pass


realtime_hub = RealtimeHub()
