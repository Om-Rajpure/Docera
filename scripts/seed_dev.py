"""Development-only seed script for Docera.

Creates a sample doctor, clinic, queue session, and OS7 admin user in development.
Refuses to run when APP_ENV == 'production'.
"""

import asyncio
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "services" / "api"))

import app.db.models  # noqa: F401
from app.core.config import get_settings
from app.core.security import hash_password
from app.db.session import close_db, get_session_factory
from app.modules.clinics.schemas import CreateClinicRequest
from app.modules.clinics.service import create_clinic
from app.modules.identity.models import PlatformAdminMembership, User
from app.modules.queue_engine.service import open_queue_session
from sqlalchemy import func, select


async def seed() -> None:
    settings = get_settings()
    if settings.app_env == "production":
        raise RuntimeError("Refusing to run dev seed script in production.")

    factory = get_session_factory()
    async with factory() as db:
        email = "doctor@docera.local"
        user = (
            await db.execute(select(User).where(func.lower(User.email) == email))
        ).scalar_one_or_none()
        if not user:
            user = User(
                full_name="Dr. Ananya Sharma",
                email=email,
                password_hash=hash_password("DoceraDev#2026"),
                auth_provider="password",
                status="active",
            )
            db.add(user)
            await db.flush()

            db.add(
                PlatformAdminMembership(
                    user_id=user.id,
                    platform_role="super_admin",
                    status="active",
                )
            )
            await db.commit()

            clinic = await create_clinic(
                db,
                owner=user,
                payload=CreateClinicRequest(
                    name="Sharma Family Clinic",
                    slug="sharma-clinic",
                    specialty="General Medicine",
                    address_line="12 MG Road",
                    city="Pune",
                    timezone="Asia/Kolkata",
                    publish_immediately=True,
                ),
            )
            print(f"Seeded clinic '{clinic.name}' at /c/{clinic.slug}")
        else:
            print("Sample dev user already exists.")

    await close_db()


if __name__ == "__main__":
    asyncio.run(seed())
