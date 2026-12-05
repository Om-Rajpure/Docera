from functools import lru_cache
from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(".env", "../../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: Literal["development", "test", "staging", "production"] = "development"
    app_name: str = "Docera"
    api_host: str = "0.0.0.0"
    api_port: int = 8000
    web_base_url: str = "http://localhost:3000"

    database_url: str = "postgresql+asyncpg://docera:docera_dev_password@localhost:5432/docera"
    database_pool_size: int = 10
    database_max_overflow: int = 20

    redis_url: str = "redis://localhost:6379/0"

    jwt_secret_key: str = Field(
        default="dev-only-change-me-in-staging-and-production-64-chars-minimum-secret",
        min_length=32,
    )
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 15
    refresh_token_expire_days: int = 30
    tracking_token_pepper: str = "dev-only-tracking-pepper-change-in-production"

    cookie_secure: bool = False
    cookie_samesite: Literal["lax", "strict", "none"] = "lax"
    cors_allowed_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    whatsapp_provider: Literal["mock", "meta", "disabled"] = "mock"
    whatsapp_access_token: str = ""
    whatsapp_phone_number_id: str = ""
    whatsapp_webhook_verify_token: str = "dev-verify-token"
    whatsapp_webhook_secret: str = "dev-webhook-secret"

    email_provider: Literal["mock", "smtp", "disabled"] = "mock"
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    email_from: str = "no-reply@docera.local"

    expo_push_access_token: str = ""
    sentry_dsn: str = ""
    log_level: str = "INFO"

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_allowed_origins.split(",") if origin.strip()]


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
