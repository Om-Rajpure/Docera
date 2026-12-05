import hashlib
import hmac
import logging
import uuid
from dataclasses import dataclass
from typing import Protocol

import httpx

from app.core.config import get_settings

logger = logging.getLogger(__name__)


@dataclass
class ProviderSendResult:
    success: bool
    provider_message_id: str | None = None
    error_code: str | None = None
    transient: bool = False


class WhatsAppProvider(Protocol):
    async def send_template(
        self,
        *,
        to_phone_e164: str,
        template_key: str,
        parameters: list[str],
        idempotency_key: str,
    ) -> ProviderSendResult: ...


class DevMockWhatsAppProvider:
    """Development mock WhatsApp adapter. Never claims real external delivery."""

    async def send_template(
        self,
        *,
        to_phone_e164: str,
        template_key: str,
        parameters: list[str],
        idempotency_key: str,
    ) -> ProviderSendResult:
        # Deliberately omit phone numbers and parameters from logs
        logger.info(
            "DevMockWhatsAppProvider simulated send",
            extra={
                "extra_fields": {
                    "template_key": template_key,
                    "idempotency_key": idempotency_key,
                    "phone_len": len(to_phone_e164),
                }
            },
        )
        return ProviderSendResult(
            success=True,
            provider_message_id=f"mock_wamid_{uuid.uuid4().hex[:16]}",
        )


class MetaCloudWhatsAppProvider:
    """Meta WhatsApp Cloud API adapter (used when WHATSAPP_PROVIDER=meta)."""

    def __init__(self, access_token: str, phone_number_id: str) -> None:
        self.access_token = access_token
        self.phone_number_id = phone_number_id

    async def send_template(
        self,
        *,
        to_phone_e164: str,
        template_key: str,
        parameters: list[str],
        idempotency_key: str,
    ) -> ProviderSendResult:
        if not self.access_token or not self.phone_number_id:
            return ProviderSendResult(success=False, error_code="WHATSAPP_NOT_CONFIGURED", transient=False)

        url = f"https://graph.facebook.com/v20.0/{self.phone_number_id}/messages"
        payload = {
            "messaging_product": "whatsapp",
            "to": to_phone_e164.lstrip("+"),
            "type": "template",
            "template": {
                "name": template_key.replace(".", "_"),
                "language": {"code": "en"},
                "components": [
                    {
                        "type": "body",
                        "parameters": [{"type": "text", "text": p} for p in parameters],
                    }
                ],
            },
        }
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(
                    url,
                    json=payload,
                    headers={"Authorization": f"Bearer {self.access_token}"},
                )
            if resp.status_code in (200, 201):
                data = resp.json()
                msg_id = (data.get("messages") or [{}])[0].get("id")
                return ProviderSendResult(success=True, provider_message_id=msg_id)
            transient = resp.status_code >= 500 or resp.status_code == 429
            return ProviderSendResult(
                success=False,
                error_code=f"META_HTTP_{resp.status_code}",
                transient=transient,
            )
        except httpx.TimeoutException:
            return ProviderSendResult(success=False, error_code="META_TIMEOUT", transient=True)
        except Exception:
            return ProviderSendResult(success=False, error_code="META_NETWORK_ERROR", transient=True)


def get_whatsapp_provider() -> WhatsAppProvider | None:
    settings = get_settings()
    if settings.whatsapp_provider == "disabled":
        return None
    if settings.whatsapp_provider == "meta":
        return MetaCloudWhatsAppProvider(
            access_token=settings.whatsapp_access_token,
            phone_number_id=settings.whatsapp_phone_number_id,
        )
    return DevMockWhatsAppProvider()


def verify_whatsapp_webhook_signature(raw_body: bytes, signature_header: str | None) -> bool:
    settings = get_settings()
    secret = settings.whatsapp_webhook_secret
    if not secret or not signature_header:
        return False
    expected = "sha256=" + hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature_header.strip())
