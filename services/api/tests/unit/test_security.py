from app.core.security import (
    create_access_token,
    decode_access_token,
    generate_opaque_token,
    hash_opaque_token,
    hash_password,
    mask_phone,
    verify_password,
)


def test_password_hash_and_verify():
    hashed = hash_password("StrongClinicPass#2026")
    assert hashed != "StrongClinicPass#2026"
    assert hashed.startswith("$argon2id$")
    assert verify_password("StrongClinicPass#2026", hashed) is True
    assert verify_password("WrongPassword", hashed) is False


def test_opaque_token_hash_is_deterministic_and_not_plaintext():
    token = generate_opaque_token()
    assert len(token) >= 32
    digest = hash_opaque_token(token)
    assert isinstance(digest, bytes)
    assert len(digest) == 32
    assert hash_opaque_token(token) == digest
    assert hash_opaque_token(token + "x") != digest


def test_jwt_roundtrip():
    jwt_str = create_access_token("user-123", {"sid": "sess-1"})
    claims = decode_access_token(jwt_str)
    assert claims["sub"] == "user-123"
    assert claims["sid"] == "sess-1"
    assert claims["type"] == "access"


def test_mask_phone():
    assert mask_phone("+919876543210") == "*********3210"
    assert mask_phone(None) is None
