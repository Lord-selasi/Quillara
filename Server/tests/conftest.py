import os
import uuid

# Must be set before any app imports so pydantic-settings loads these values
os.environ.setdefault("DATABASE_URL", "sqlite:///./test_quillara.db")
os.environ.setdefault("SECRET_KEY", "test-secret-key-minimum-32-chars-here!!")
os.environ.setdefault("REDIS_URL", "redis://localhost:6379/0")

import pytest
from unittest.mock import AsyncMock, MagicMock, patch
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.main import app
from app.db.base import Base
from app.db.session import get_db
from app.models.document import Document, DocumentStatus

TEST_DATABASE_URL = "sqlite:///./test_quillara.db"

engine = create_engine(
    TEST_DATABASE_URL,
    connect_args={"check_same_thread": False},
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db


def mark_doc_ready(doc_id: int) -> None:
    """Simulate worker completion: set document status to ready."""
    db = TestingSessionLocal()
    try:
        doc = db.query(Document).filter(Document.id == doc_id).first()
        if doc:
            doc.status = DocumentStatus.ready
            db.commit()
    finally:
        db.close()


def make_mock_redis():
    # Pipeline methods queue commands synchronously; only execute() is awaited.
    pipeline = MagicMock()
    pipeline.__aenter__ = AsyncMock(return_value=pipeline)
    pipeline.__aexit__ = AsyncMock(return_value=None)
    pipeline.zremrangebyscore = MagicMock()
    pipeline.zadd = MagicMock()
    pipeline.zcard = MagicMock()
    pipeline.expire = MagicMock()
    pipeline.execute = AsyncMock(return_value=[0, 0, 1, True])

    redis = AsyncMock()
    redis.ping = AsyncMock()
    redis.aclose = AsyncMock()
    redis.pipeline = MagicMock(return_value=pipeline)
    redis.zrem = AsyncMock()
    redis.zrange = AsyncMock(return_value=[])
    # JWT denylist — return 0 (not blocked) so auth tests pass
    redis.exists = AsyncMock(return_value=0)
    redis.setex = AsyncMock(return_value=True)
    # Orphan reaper lock — return True (acquired) so startup reaper runs in tests
    redis.set = AsyncMock(return_value=True)
    return redis


def make_mock_arq_pool():
    pool = AsyncMock()
    pool.enqueue_job = AsyncMock()
    pool.aclose = AsyncMock()
    return pool


@pytest.fixture(scope="session")
def client():
    Base.metadata.create_all(bind=engine)
    mock_redis = make_mock_redis()
    mock_arq = make_mock_arq_pool()
    with patch("redis.asyncio.from_url", return_value=mock_redis):
        with patch("app.main.create_pool", return_value=mock_arq):
            with TestClient(app) as c:
                yield c
    Base.metadata.drop_all(bind=engine)
    if os.path.exists("./test_quillara.db"):
        os.remove("./test_quillara.db")


def unique_user() -> dict:
    """Returns a unique registration payload to avoid conflicts between tests."""
    uid = uuid.uuid4().hex[:8]
    return {
        "email": f"user_{uid}@test.com",
        "username": f"user_{uid}",
        "password": "TestPass1",
    }


def verify_user_in_db(user_id: int) -> None:
    """Bypass email verification for test users by directly setting email_verified."""
    from app.models.user import User
    db = TestingSessionLocal()
    try:
        user = db.query(User).filter(User.id == user_id).first()
        if user:
            user.email_verified = True
            db.commit()
    finally:
        db.close()


@pytest.fixture(scope="session")
def registered_user(client):
    data = unique_user()
    response = client.post("/api/v1/auth/register", json=data)
    assert response.status_code == 201
    user = response.json()
    verify_user_in_db(user["id"])
    return {**user, "password": data["password"]}


@pytest.fixture(scope="session")
def auth_headers(client, registered_user):
    # Login sets the httpOnly cookie; generate a Bearer token directly for
    # explicit header-based auth since TestClient cookie jars are shared.
    from app.core.security import create_access_token
    from datetime import timedelta

    token = create_access_token(
        data={"sub": str(registered_user["id"]), "username": registered_user["username"]},
        expires_delta=timedelta(minutes=60),
    )
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture(autouse=True)
def _reset_client_cookies(client):
    """Clear the shared TestClient cookie jar after every test.

    The session-scoped client retains cookies set by login endpoints, which
    causes later tests to authenticate as the wrong user (cookie beats Bearer
    in get_current_user). Clearing after each test gives every test a clean
    slate without sacrificing the speed benefit of a single shared client.
    """
    yield
    client.cookies.clear()
