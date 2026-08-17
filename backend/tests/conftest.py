import asyncio
import os
import pytest
import pytest_asyncio
from httpx import AsyncClient, ASGITransport
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.pool import StaticPool

# Set test environment settings before importing app
os.environ["DATABASE_URL"] = "sqlite+aiosqlite:///:memory:"
os.environ["REDIS_URL"] = "redis://localhost:6379/1"
os.environ["ENVIRONMENT"] = "testing"
os.environ["DEBUG"] = "true"

from app.database import Base, get_db
from app.main import app
from app.models.user import User
from app.auth.security import hash_password

test_engine = create_async_engine(
    "sqlite+aiosqlite:///:memory:",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)

TestingAsyncSession = async_sessionmaker(
    bind=test_engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autocommit=False,
    autoflush=False,
)


@pytest_asyncio.fixture(scope="session", autouse=True)
async def setup_test_db():
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
    await test_engine.dispose()


@pytest_asyncio.fixture
async def db_session():
    async with TestingAsyncSession() as session:
        yield session
        await session.rollback()


@pytest_asyncio.fixture
async def client():
    async def override_get_db():
        async with TestingAsyncSession() as session:
            try:
                yield session
            finally:
                await session.close()

    app.dependency_overrides[get_db] = override_get_db

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac

    app.dependency_overrides.clear()


@pytest_asyncio.fixture
async def alice_user(db_session: AsyncSession):
    user = User(
        email="alice@example.com",
        username="alice",
        hashed_password=hash_password("AliceSecurePassword123!"),
        full_name="Alice Adams",
    )
    db_session.add(user)
    try:
        await db_session.commit()
        await db_session.refresh(user)
    except Exception:
        await db_session.rollback()
    return user


@pytest_asyncio.fixture
async def bob_user(db_session: AsyncSession):
    user = User(
        email="bob@example.com",
        username="bob",
        hashed_password=hash_password("BobSecurePassword123!"),
        full_name="Bob Brown",
    )
    db_session.add(user)
    try:
        await db_session.commit()
        await db_session.refresh(user)
    except Exception:
        await db_session.rollback()
    return user


@pytest_asyncio.fixture
async def alice_token(client: AsyncClient, alice_user: User):
    resp = await client.post(
        "/api/v1/auth/login",
        json={"username_or_email": "alice@example.com", "password": "AliceSecurePassword123!"},
    )
    data = resp.json()
    return data["access_token"]


@pytest_asyncio.fixture
async def bob_token(client: AsyncClient, bob_user: User):
    resp = await client.post(
        "/api/v1/auth/login",
        json={"username_or_email": "bob@example.com", "password": "BobSecurePassword123!"},
    )
    data = resp.json()
    return data["access_token"]
