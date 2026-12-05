import os
from collections.abc import AsyncGenerator

import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

# Point tests at isolated docera_test PostgreSQL database
TEST_DATABASE_URL = os.environ.get(
    "TEST_DATABASE_URL",
    "postgresql+asyncpg://docera:docera_dev_password@localhost:5432/docera_test",
)
os.environ["DATABASE_URL"] = TEST_DATABASE_URL
os.environ["APP_ENV"] = "test"

import app.db.models  # noqa: F401, E402
from app.core.config import get_settings  # noqa: E402
from app.core.redis_client import close_redis, get_redis  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.db.session import close_db  # noqa: E402
from app.main import app  # noqa: E402

get_settings.cache_clear()


@pytest_asyncio.fixture(scope="session", loop_scope="session")
async def setup_test_db():
    redis = get_redis()
    keys = await redis.keys("rl:*")
    if keys:
        await redis.delete(*keys)
    await close_redis()

    engine = create_async_engine(TEST_DATABASE_URL, pool_pre_ping=True)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)
    await engine.dispose()
    yield
    engine = create_async_engine(TEST_DATABASE_URL, pool_pre_ping=True)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
    await engine.dispose()


@pytest_asyncio.fixture
async def db_session(setup_test_db) -> AsyncGenerator[AsyncSession, None]:
    engine = create_async_engine(TEST_DATABASE_URL, pool_pre_ping=True)
    factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    async with factory() as session:
        yield session
    await engine.dispose()


@pytest_asyncio.fixture(autouse=True)
async def cleanup_singletons():
    yield
    await close_redis()
    await close_db()


@pytest_asyncio.fixture
async def client(setup_test_db) -> AsyncGenerator[AsyncClient, None]:
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as ac:
        yield ac
