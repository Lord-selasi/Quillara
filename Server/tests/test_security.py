import asyncio
import pytest
from jose import jwt
from datetime import timedelta

from app.core.security import (
    get_password_hash,
    verify_password,
    create_access_token,
)
from app.config import settings


class TestPasswordHashing:
    def test_hash_is_not_plaintext(self):
        hashed = get_password_hash("MyPassword1")
        assert hashed != "MyPassword1"

    def test_hash_is_deterministically_different(self):
        # Argon2 uses a salt — same password produces different hashes
        h1 = get_password_hash("MyPassword1")
        h2 = get_password_hash("MyPassword1")
        assert h1 != h2

    def test_verify_correct_password(self):
        hashed = get_password_hash("MyPassword1")
        assert verify_password("MyPassword1", hashed) is True

    def test_verify_wrong_password(self):
        hashed = get_password_hash("MyPassword1")
        assert verify_password("WrongPassword1", hashed) is False

    def test_verify_empty_password(self):
        hashed = get_password_hash("MyPassword1")
        assert verify_password("", hashed) is False


class TestJWT:
    def test_create_access_token_returns_string(self):
        token = create_access_token(data={"sub": "1", "username": "testuser"})
        assert isinstance(token, str)
        assert len(token) > 0

    def test_token_contains_correct_subject(self):
        token = create_access_token(data={"sub": "42", "username": "testuser"})
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        assert payload["sub"] == "42"
        assert payload["username"] == "testuser"

    def test_token_contains_expiry(self):
        token = create_access_token(data={"sub": "1", "username": "testuser"})
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        assert "exp" in payload

    def test_token_respects_custom_expiry(self):
        from datetime import datetime, timezone
        token = create_access_token(
            data={"sub": "1", "username": "testuser"},
            expires_delta=timedelta(minutes=60),
        )
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        exp = datetime.fromtimestamp(payload["exp"], tz=timezone.utc)
        now = datetime.now(tz=timezone.utc)
        # Token should expire roughly 60 minutes from now (allow 5s drift)
        assert 3550 < (exp - now).total_seconds() < 3650

    def test_token_invalid_with_wrong_secret(self):
        from jose import JWTError
        token = create_access_token(data={"sub": "1", "username": "testuser"})
        with pytest.raises(JWTError):
            jwt.decode(token, "wrong-secret", algorithms=[settings.ALGORITHM])
