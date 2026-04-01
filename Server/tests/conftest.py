import os
import uuid

# Must be set before any app imports so pydantic-settings loads these values
os.environ.setdefault("DATABASE_URL", "sqlite:///./test_studyaid.db")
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

TEST_DATABASE_URL = "sqlite:///./test_studyaid.db"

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


def make_mock_redis():
    # Pipeline methods (zremrangebyscore, zadd, zcard, expire) are NOT awaited —
    # they queue commands. Only execute() is awaited. Use MagicMock for the queuing
    # methods to avoid "coroutine never awaited" warnings.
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
    return redis


@pytest.fixture(scope="session")
def client():
    Base.metadata.create_all(bind=engine)
    mock_redis = make_mock_redis()
    with patch("redis.asyncio.from_url", return_value=mock_redis):
        with TestClient(app) as c:
            yield c
    Base.metadata.drop_all(bind=engine)
    if os.path.exists("./test_studyaid.db"):
        os.remove("./test_studyaid.db")


def unique_user() -> dict:
    """Returns unique registration payload to avoid conflicts between tests."""
    uid = uuid.uuid4().hex[:8]
    return {
        "email": f"user_{uid}@test.com",
        "username": f"user_{uid}",
        "password": "TestPass1",
    }


@pytest.fixture(scope="session")
def registered_user(client):
    data = unique_user()
    response = client.post("/api/v1/auth/register", json=data)
    assert response.status_code == 201
    return {**response.json(), "password": data["password"]}


@pytest.fixture(scope="session")
def auth_headers(client, registered_user):
    response = client.post(
        "/api/v1/auth/login",
        data={
            "username": registered_user["username"],
            "password": registered_user["password"],
        },
        headers={"Content-Type": "application/x-www-form-urlencoded"},
    )
    assert response.status_code == 200
    token = response.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}
