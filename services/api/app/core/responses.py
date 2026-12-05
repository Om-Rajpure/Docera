from typing import Any

from app.core.logging import request_id_ctx


def ok_response(data: Any) -> dict[str, Any]:
    return {
        "data": data,
        "meta": {
            "request_id": request_id_ctx.get(),
            "api_version": "v1",
        },
    }


def error_response(code: str, message: str, details: dict[str, Any] | None = None) -> dict[str, Any]:
    return {
        "error": {
            "code": code,
            "message": message,
            "details": details or {},
            "request_id": request_id_ctx.get(),
        }
    }
