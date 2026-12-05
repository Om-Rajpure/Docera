import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Query, WebSocket, WebSocketDisconnect
from jwt import InvalidTokenError
from sqlalchemy import select

from app.core.security import decode_access_token, hash_opaque_token
from app.db.session import get_session_factory
from app.modules.clinics.models import ClinicMembership
from app.modules.identity.models import AuthSession, User
from app.modules.patient_access.models import PatientTrackingToken
from app.modules.queue_engine.models import QueueSession
from app.modules.realtime.publisher import realtime_hub

router = APIRouter(tags=["Realtime WebSockets"])


@router.websocket("/ws/queue-sessions/{session_id}")
async def ws_staff_queue_session(
    websocket: WebSocket,
    session_id: uuid.UUID,
    token: str | None = Query(default=None),
) -> None:
    raw_token = token or websocket.cookies.get("docera_access")
    if not raw_token:
        await websocket.close(code=4401)
        return

    try:
        claims = decode_access_token(raw_token)
        user_id = uuid.UUID(claims["sub"])
        auth_session_id = uuid.UUID(claims["sid"])
    except (InvalidTokenError, KeyError, ValueError):
        await websocket.close(code=4401)
        return

    factory = get_session_factory()
    async with factory() as db:
        auth_sess = (
            await db.execute(select(AuthSession).where(AuthSession.id == auth_session_id))
        ).scalar_one_or_none()
        user = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
        q_sess = (await db.execute(select(QueueSession).where(QueueSession.id == session_id))).scalar_one_or_none()
        if not auth_sess or auth_sess.revoked_at is not None or not user or user.status != "active" or not q_sess:
            await websocket.close(code=4401)
            return

        membership = (
            await db.execute(
                select(ClinicMembership).where(
                    ClinicMembership.clinic_id == q_sess.clinic_id,
                    ClinicMembership.user_id == user.id,
                    ClinicMembership.status == "active",
                )
            )
        ).scalar_one_or_none()
        if not membership:
            await websocket.close(code=4403)
            return
        current_version = q_sess.queue_version

    await websocket.accept()
    await realtime_hub.register_session(session_id, websocket)
    await websocket.send_json(
        {
            "event": "queue.snapshot_required",
            "event_id": str(uuid.uuid4()),
            "queue_version": current_version,
            "occurred_at": datetime.now(UTC).isoformat(),
            "data": {"reason": "connected"},
        }
    )
    try:
        while True:
            msg = await websocket.receive_text()
            if msg == "ping":
                await websocket.send_text("pong")
    except WebSocketDisconnect:
        await realtime_hub.unregister_session(session_id, websocket)
    except Exception:
        await realtime_hub.unregister_session(session_id, websocket)


@router.websocket("/ws/track/{tracking_token}")
async def ws_patient_track(
    websocket: WebSocket,
    tracking_token: str,
) -> None:
    token_hash = hash_opaque_token(tracking_token)
    now = datetime.now(UTC)
    factory = get_session_factory()
    async with factory() as db:
        token_row = (
            await db.execute(select(PatientTrackingToken).where(PatientTrackingToken.token_hash == token_hash))
        ).scalar_one_or_none()
        if not token_row or token_row.revoked_at is not None or token_row.expires_at <= now:
            await websocket.close(code=4404)
            return
        entry_id = token_row.queue_entry_id

    await websocket.accept()
    await realtime_hub.register_track(entry_id, websocket)
    try:
        while True:
            msg = await websocket.receive_text()
            if msg == "ping":
                await websocket.send_text("pong")
    except WebSocketDisconnect:
        await realtime_hub.unregister_track(entry_id, websocket)
    except Exception:
        await realtime_hub.unregister_track(entry_id, websocket)
