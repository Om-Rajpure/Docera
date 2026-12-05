import logging
import uuid
from contextlib import asynccontextmanager

import sentry_sdk
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from app.api.v1.routers import admin as admin_router
from app.api.v1.routers import auth as auth_router
from app.api.v1.routers import bookings as bookings_router
from app.api.v1.routers import clinics as clinics_router
from app.api.v1.routers import notifications as notifications_router
from app.api.v1.routers import public as public_router
from app.api.v1.routers import queue as queue_router
from app.api.v1.routers import ws as ws_router
from app.core.config import get_settings
from app.core.exceptions import AppError
from app.core.logging import configure_logging, request_id_ctx
from app.core.redis_client import check_redis_health, close_redis
from app.core.responses import error_response, ok_response
from app.db.session import check_db_health, close_db

settings = get_settings()
configure_logging(settings.log_level)
logger = logging.getLogger(__name__)

if settings.sentry_dsn:
    sentry_sdk.init(dsn=settings.sentry_dsn, environment=settings.app_env)


class RequestContextMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        req_id = request.headers.get("X-Request-ID") or f"req_{uuid.uuid4().hex[:16]}"
        token = request_id_ctx.set(req_id)
        try:
            response = await call_next(request)
            response.headers["X-Request-ID"] = req_id
            response.headers["X-Content-Type-Options"] = "nosniff"
            response.headers["X-Frame-Options"] = "DENY"
            response.headers["Referrer-Policy"] = "no-referrer"
            return response
        finally:
            request_id_ctx.reset(token)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    logger.info("Docera API starting", extra={"extra_fields": {"env": settings.app_env}})
    yield
    await close_redis()
    await close_db()
    logger.info("Docera API stopped")


def create_app() -> FastAPI:
    app = FastAPI(
        title="Docera API",
        description="Docera — Smarter Clinic Management (An OS7 Product)",
        version="0.1.0",
        docs_url="/api/docs",
        openapi_url="/api/openapi.json",
        lifespan=lifespan,
    )

    app.add_middleware(RequestContextMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["*"],
        expose_headers=["X-Request-ID"],
    )

    @app.exception_handler(AppError)
    async def app_error_handler(_request: Request, exc: AppError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content=error_response(exc.code, exc.message, exc.details),
        )

    @app.exception_handler(RequestValidationError)
    async def validation_error_handler(_request: Request, exc: RequestValidationError) -> JSONResponse:
        return JSONResponse(
            status_code=422,
            content=error_response(
                "VALIDATION_ERROR",
                "Request validation failed.",
                {"errors": exc.errors()},
            ),
        )

    @app.exception_handler(Exception)
    async def unhandled_error_handler(_request: Request, exc: Exception) -> JSONResponse:
        logger.exception("Unhandled server exception", extra={"extra_fields": {"type": type(exc).__name__}})
        return JSONResponse(
            status_code=500,
            content=error_response("INTERNAL_ERROR", "An unexpected server error occurred."),
        )

    @app.get("/health", tags=["Health"])
    async def health() -> dict:
        return ok_response({"status": "ok", "service": "docera-api", "env": settings.app_env})

    @app.get("/ready", tags=["Health"])
    async def readiness() -> JSONResponse:
        db_ok = await check_db_health()
        redis_ok = await check_redis_health()
        status_code = 200 if (db_ok and redis_ok) else 503
        return JSONResponse(
            status_code=status_code,
            content=ok_response(
                {
                    "status": "ready" if (db_ok and redis_ok) else "degraded",
                    "postgres": "up" if db_ok else "down",
                    "redis": "up" if redis_ok else "down",
                }
            ),
        )

    @app.get("/api/v1/health", tags=["Health"])
    async def api_v1_health() -> dict:
        db_ok = await check_db_health()
        redis_ok = await check_redis_health()
        return ok_response(
            {
                "status": "ok" if (db_ok and redis_ok) else "degraded",
                "postgres": "up" if db_ok else "down",
                "redis": "up" if redis_ok else "down",
                "version": "0.1.0",
            }
        )

    app.include_router(auth_router.router, prefix="/api/v1")
    app.include_router(clinics_router.router, prefix="/api/v1")
    app.include_router(queue_router.router, prefix="/api/v1")
    app.include_router(bookings_router.router, prefix="/api/v1")
    app.include_router(public_router.router, prefix="/api/v1")
    app.include_router(notifications_router.router, prefix="/api/v1")
    app.include_router(ws_router.router, prefix="/api/v1")
    app.include_router(admin_router.router, prefix="/api/v1")

    return app


app = create_app()
