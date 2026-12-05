import pytest
from pydantic import ValidationError

from app.modules.clinics.schemas import CreateClinicRequest, InviteStaffRequest, UpdateClinicRequest


def test_create_clinic_defaults_timezone_to_asia_kolkata() -> None:
    req = CreateClinicRequest(name="Deshmukh Family Clinic")
    assert req.timezone == "Asia/Kolkata"
    assert req.public_phone is None


@pytest.mark.parametrize("phone", ["9876543210", "9123456789", "6000000000", "7123456789", "8123456789"])
def test_clinic_valid_indian_mobile_accepted(phone: str) -> None:
    req = CreateClinicRequest(name="Arogya Clinic", public_phone=phone)
    assert req.public_phone == phone

    upd = UpdateClinicRequest(public_phone=phone)
    assert upd.public_phone == phone


def test_clinic_empty_public_phone_normalized_to_none() -> None:
    req = CreateClinicRequest(name="Arogya Clinic", public_phone="   ")
    assert req.public_phone is None


@pytest.mark.parametrize(
    "phone",
    [
        "987654321",
        "98765432101",
        "1234567890",
        "5876543210",
        "98AB543210",
        "+919876543210",
        "98765-43210",
    ],
)
def test_clinic_invalid_indian_mobile_rejected(phone: str) -> None:
    with pytest.raises(ValidationError):
        CreateClinicRequest(name="Arogya Clinic", public_phone=phone)

    with pytest.raises(ValidationError):
        UpdateClinicRequest(public_phone=phone)


def test_invite_staff_normalizes_indian_mobile_and_rejects_invalid() -> None:
    inv = InviteStaffRequest(
        full_name="Priya Patil",
        email="priya@clinic.in",
        phone_e164="9876543210",
        role="receptionist",
        permission_bundle="basic",
    )
    assert inv.phone_e164 == "+919876543210"

    with pytest.raises(ValidationError):
        InviteStaffRequest(
            full_name="Priya Patil",
            email="priya@clinic.in",
            phone_e164="1234567890",
            role="receptionist",
        )
