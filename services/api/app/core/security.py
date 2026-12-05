import hashlib
import hmac
import secrets
from datetime import UTC, datetime, timedelta
from typing import Any

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError

from app.core.config import get_settings

_password_hasher = PasswordHasher(
    time_cost=3,
    memory_cost=65536,
    parallelism=4,
)


def hash_password(password: str) -> str:
    return _password_hasher.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return _password_hasher.verify(password_hash, password)
    except VerifyMismatchError:
        return False


def generate_opaque_token(nbytes: int = 32) -> str:
    return secrets.token_urlsafe(nbytes)


def hash_opaque_token(token: str, pepper: str = "") -> bytes:
    """One-way HMAC-SHA256 digest stored as BYTEA in PostgreSQL."""
    settings = get_settings()
    key = (pepper or settings.tracking_token_pepper).encode("utf-8")
    return hmac.new(key, token.encode("utf-8"), hashlib.sha256).digest()


def hash_ip(ip_address: str | None) -> bytes | None:
    if not ip_address:
        return None
    settings = get_settings()
    return hmac.new(
        settings.tracking_token_pepper.encode("utf-8"),
        ip_address.encode("utf-8"),
        hashlib.sha256,
    ).digest()


def create_access_token(subject: str, extra_claims: dict[str, Any] | None = None) -> str:
    settings = get_settings()
    now = datetime.now(UTC)
    exp = now + timedelta(minutes=settings.access_token_expire_minutes)
    payload: dict[str, Any] = {
        "sub": subject,
        "iat": int(now.timestamp()),
        "exp": int(exp.timestamp()),
        "type": "access",
    }
    if extra_claims:
        payload.update(extra_claims)
    return jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str) -> dict[str, Any]:
    settings = get_settings()
    return jwt.decode(
        token,
        settings.jwt_secret_key,
        algorithms=[settings.jwt_algorithm],
        options={"require": ["sub", "exp", "iat"]},
    )


def mask_phone(phone_e164: str | None) -> str | None:
    if not phone_e164:
        return None
    if len(phone_e164) <= 4:
        return "****"
    return f"{'*' * (len(phone_e164) - 4)}{phone_e164[-4:]}"
