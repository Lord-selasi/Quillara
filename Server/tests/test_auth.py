from datetime import datetime, timedelta, timezone

import pytest
from tests.conftest import unique_user, TestingSessionLocal
from app.models.user import User
from app.core.security import hash_verification_code


def _set_verification_code(email: str, code: str, *, expires_in_min: int = 10, attempts: int = 0) -> None:
    """Set a known verification code on a registered (unverified) user for testing."""
    db = TestingSessionLocal()
    try:
        user = db.query(User).filter(User.email == email).first()
        user.email_verified = False
        user.email_verification_code = hash_verification_code(code)
        user.email_verification_code_expires_at = (
            datetime.now(timezone.utc) + timedelta(minutes=expires_in_min)
        )
        user.email_verification_code_attempts = attempts
        db.commit()
    finally:
        db.close()


class TestRegister:
    def test_register_success(self, client):
        data = unique_user()
        res = client.post("/api/v1/auth/register", json=data)
        assert res.status_code == 201
        body = res.json()
        assert body["email"] == data["email"]
        assert body["username"] == data["username"]
        assert "hashed_password" not in body
        assert body["is_active"] is True
        assert body["is_premium"] is False

    def test_register_duplicate_email(self, client):
        data = unique_user()
        client.post("/api/v1/auth/register", json=data)
        import uuid
        duplicate = {**data, "username": f"other_{uuid.uuid4().hex[:6]}"}
        res = client.post("/api/v1/auth/register", json=duplicate)
        assert res.status_code == 409
        assert res.json()["detail"] == "Account already exists"

    def test_register_duplicate_username(self, client):
        data = unique_user()
        client.post("/api/v1/auth/register", json=data)
        import uuid
        duplicate = {**data, "email": f"other_{uuid.uuid4().hex[:6]}@test.com"}
        res = client.post("/api/v1/auth/register", json=duplicate)
        assert res.status_code == 409
        assert res.json()["detail"] == "Account already exists"

    def test_register_invalid_email(self, client):
        data = {**unique_user(), "email": "not-an-email"}
        res = client.post("/api/v1/auth/register", json=data)
        assert res.status_code == 422

    def test_register_weak_password_no_digit(self, client):
        data = {**unique_user(), "password": "NoDigitsHere"}
        res = client.post("/api/v1/auth/register", json=data)
        assert res.status_code == 422

    def test_register_weak_password_no_letter(self, client):
        data = {**unique_user(), "password": "12345678"}
        res = client.post("/api/v1/auth/register", json=data)
        assert res.status_code == 422

    def test_register_invalid_username_special_chars(self, client):
        data = {**unique_user(), "username": "bad user!"}
        res = client.post("/api/v1/auth/register", json=data)
        assert res.status_code == 422

    def test_register_username_too_short(self, client):
        data = {**unique_user(), "username": "ab"}
        res = client.post("/api/v1/auth/register", json=data)
        assert res.status_code == 422


class TestLogin:
    def test_login_with_username(self, client, registered_user):
        res = client.post(
            "/api/v1/auth/login",
            data={"username": registered_user["username"], "password": registered_user["password"]},
            headers={"Content-Type": "application/x-www-form-urlencoded"},
        )
        assert res.status_code == 200
        assert res.json()["message"] == "Login successful"
        assert "access_token" in res.cookies
        assert "csrf_token" in res.cookies

    def test_login_with_email(self, client, registered_user):
        res = client.post(
            "/api/v1/auth/login",
            data={"username": registered_user["email"], "password": registered_user["password"]},
            headers={"Content-Type": "application/x-www-form-urlencoded"},
        )
        assert res.status_code == 200
        assert res.json()["message"] == "Login successful"

    def test_login_wrong_password(self, client, registered_user):
        res = client.post(
            "/api/v1/auth/login",
            data={"username": registered_user["username"], "password": "WrongPass1"},
            headers={"Content-Type": "application/x-www-form-urlencoded"},
        )
        assert res.status_code == 401

    def test_login_nonexistent_user(self, client):
        res = client.post(
            "/api/v1/auth/login",
            data={"username": "ghost@nowhere.com", "password": "SomePass1"},
            headers={"Content-Type": "application/x-www-form-urlencoded"},
        )
        assert res.status_code == 401

    def test_login_oversized_input_rejected(self, client):
        res = client.post(
            "/api/v1/auth/login",
            data={"username": "a" * 300, "password": "SomePass1"},
            headers={"Content-Type": "application/x-www-form-urlencoded"},
        )
        assert res.status_code == 422

    def test_login_missing_fields(self, client):
        res = client.post(
            "/api/v1/auth/login",
            data={},
            headers={"Content-Type": "application/x-www-form-urlencoded"},
        )
        assert res.status_code == 422


class TestMe:
    def test_me_returns_current_user(self, client, auth_headers, registered_user):
        res = client.get("/api/v1/auth/me", headers=auth_headers)
        assert res.status_code == 200
        body = res.json()
        assert body["email"] == registered_user["email"]
        assert body["username"] == registered_user["username"]
        assert "hashed_password" not in body

    def test_me_requires_auth(self, client):
        res = client.get("/api/v1/auth/me")
        assert res.status_code == 401

    def test_me_rejects_invalid_token(self, client):
        res = client.get("/api/v1/auth/me", headers={"Authorization": "Bearer invalidtoken"})
        assert res.status_code == 401


class TestChangePassword:
    def test_change_password_success(self, client):
        from app.core.security import create_access_token
        from datetime import timedelta

        data = unique_user()
        reg_res = client.post("/api/v1/auth/register", json=data)
        assert reg_res.status_code == 201
        user_id = reg_res.json()["id"]

        token = create_access_token(
            data={"sub": str(user_id), "username": data["username"]},
            expires_delta=timedelta(minutes=30),
        )
        headers = {"Authorization": f"Bearer {token}"}

        res = client.post(
            "/api/v1/auth/change-password",
            json={
                "old_password": data["password"],
                "new_password": "NewSecure2",
                "confirm_password": "NewSecure2",
            },
            headers=headers,
        )
        assert res.status_code == 200
        assert res.json()["status"] == "success"

    def test_change_password_wrong_old_password(self, client, auth_headers):
        res = client.post(
            "/api/v1/auth/change-password",
            json={
                "old_password": "WrongOldPass1",
                "new_password": "NewSecure2",
                "confirm_password": "NewSecure2",
            },
            headers=auth_headers,
        )
        assert res.status_code == 400

    def test_change_password_mismatch(self, client, auth_headers):
        res = client.post(
            "/api/v1/auth/change-password",
            json={
                "old_password": "TestPass1",
                "new_password": "NewSecure2",
                "confirm_password": "DifferentPass2",
            },
            headers=auth_headers,
        )
        assert res.status_code == 422

    def test_change_password_requires_auth(self, client):
        res = client.post(
            "/api/v1/auth/change-password",
            json={
                "old_password": "OldPass1",
                "new_password": "NewPass1",
                "confirm_password": "NewPass1",
            },
        )
        assert res.status_code == 401

    def test_change_password_same_as_old(self, client, auth_headers):
        res = client.post(
            "/api/v1/auth/change-password",
            json={
                "old_password": "TestPass1",
                "new_password": "TestPass1",
                "confirm_password": "TestPass1",
            },
            headers=auth_headers,
        )
        assert res.status_code == 400


class TestAdminMetrics:
    def _admin_headers(self, client) -> dict:
        """Register a user, promote to admin, return auth headers."""
        from app.core.security import create_access_token
        from datetime import timedelta

        data = unique_user()
        client.post("/api/v1/auth/register", json=data)
        db = TestingSessionLocal()
        try:
            user = db.query(User).filter(User.email == data["email"]).first()
            user.is_admin = True
            db.commit()
            user_id, username = user.id, user.username
        finally:
            db.close()
        token = create_access_token(
            data={"sub": str(user_id), "username": username},
            expires_delta=timedelta(minutes=30),
        )
        return {"Authorization": f"Bearer {token}"}

    def test_metrics_requires_auth(self, client):
        res = client.get("/api/v1/admin/metrics")
        assert res.status_code == 401

    def test_metrics_requires_admin(self, client, auth_headers):
        res = client.get("/api/v1/admin/metrics", headers=auth_headers)
        assert res.status_code == 403

    def test_metrics_returns_expected_shape(self, client):
        headers = self._admin_headers(client)
        res = client.get("/api/v1/admin/metrics", headers=headers)
        assert res.status_code == 200
        body = res.json()
        assert "total_requests" in body
        assert "uptime_seconds" in body
        assert "status_codes" in body
        assert "endpoints" in body
        assert "recent_errors" in body
        assert "rate_limit_hits" in body


# ---------------------------------------------------------------------------
# POST /api/v1/auth/forgot-password
# ---------------------------------------------------------------------------

class TestForgotPassword:
    def _get_reset_token(self, email: str):
        """Read the reset token directly from the test DB."""
        db = TestingSessionLocal()
        try:
            user = db.query(User).filter(User.email == email).first()
            return user.reset_token if user else None
        finally:
            db.close()

    def test_forgot_password_registered_email_returns_202(self, client):
        data = unique_user()
        client.post("/api/v1/auth/register", json=data)
        res = client.post("/api/v1/auth/forgot-password", json={"email": data["email"]})
        assert res.status_code == 202
        assert "message" in res.json()

    def test_forgot_password_sets_reset_token_in_db(self, client):
        data = unique_user()
        client.post("/api/v1/auth/register", json=data)
        client.post("/api/v1/auth/forgot-password", json={"email": data["email"]})
        token = self._get_reset_token(data["email"])
        assert token is not None
        assert len(token) > 10

    def test_forgot_password_unregistered_email_still_returns_202(self, client):
        """Never reveal whether an email is registered."""
        res = client.post(
            "/api/v1/auth/forgot-password",
            json={"email": "ghost@nowhere.com"},
        )
        assert res.status_code == 202

    def test_forgot_password_invalid_email_returns_422(self, client):
        res = client.post(
            "/api/v1/auth/forgot-password",
            json={"email": "not-an-email"},
        )
        assert res.status_code == 422

    def test_forgot_password_missing_body_returns_422(self, client):
        res = client.post("/api/v1/auth/forgot-password", json={})
        assert res.status_code == 422


# ---------------------------------------------------------------------------
# POST /api/v1/auth/reset-password
# ---------------------------------------------------------------------------

class TestResetPassword:
    def _register_and_get_token(self, client) -> tuple[dict, str]:
        """Register a user, set a known reset token directly in DB, return (user_data, plaintext_token)."""
        import hashlib
        import secrets
        from datetime import datetime, timedelta, timezone

        data = unique_user()
        client.post("/api/v1/auth/register", json=data)

        plaintext = secrets.token_urlsafe(32)
        token_hash = hashlib.sha256(plaintext.encode()).hexdigest()

        db = TestingSessionLocal()
        try:
            user = db.query(User).filter(User.email == data["email"]).first()
            user.email_verified = True
            user.reset_token = token_hash
            user.reset_token_expires_at = datetime.now(timezone.utc) + timedelta(minutes=30)
            db.commit()
        finally:
            db.close()

        return data, plaintext

    def test_reset_password_success(self, client):
        data, token = self._register_and_get_token(client)
        res = client.post(
            "/api/v1/auth/reset-password",
            json={
                "token": token,
                "new_password": "NewPass123",
                "confirm_password": "NewPass123",
            },
        )
        assert res.status_code == 200
        assert "reset" in res.json()["message"].lower()

    def test_reset_password_allows_login_with_new_password(self, client):
        data, token = self._register_and_get_token(client)
        client.post(
            "/api/v1/auth/reset-password",
            json={
                "token": token,
                "new_password": "NewPass123",
                "confirm_password": "NewPass123",
            },
        )
        login_res = client.post(
            "/api/v1/auth/login",
            data={"username": data["username"], "password": "NewPass123"},
            headers={"Content-Type": "application/x-www-form-urlencoded"},
        )
        assert login_res.status_code == 200
        assert login_res.json()["message"] == "Login successful"

    def test_reset_password_old_password_no_longer_works(self, client):
        data, token = self._register_and_get_token(client)
        client.post(
            "/api/v1/auth/reset-password",
            json={
                "token": token,
                "new_password": "NewPass123",
                "confirm_password": "NewPass123",
            },
        )
        login_res = client.post(
            "/api/v1/auth/login",
            data={"username": data["username"], "password": data["password"]},
            headers={"Content-Type": "application/x-www-form-urlencoded"},
        )
        assert login_res.status_code == 401

    def test_reset_password_clears_token_after_use(self, client):
        """Token must be single-use: a second reset with the same token fails."""
        data, token = self._register_and_get_token(client)
        client.post(
            "/api/v1/auth/reset-password",
            json={"token": token, "new_password": "NewPass123", "confirm_password": "NewPass123"},
        )

        # Verify DB state — token fields must be nulled after use
        db = TestingSessionLocal()
        try:
            user = db.query(User).filter(User.email == data["email"]).first()
            assert user.reset_token is None
            assert user.reset_token_expires_at is None
        finally:
            db.close()

        # Second attempt with the same token must be rejected
        res = client.post(
            "/api/v1/auth/reset-password",
            json={"token": token, "new_password": "AnotherPass1", "confirm_password": "AnotherPass1"},
        )
        assert res.status_code == 400

    def test_reset_password_invalid_token_returns_400(self, client):
        res = client.post(
            "/api/v1/auth/reset-password",
            json={
                "token": "completely-fake-token",
                "new_password": "NewPass123",
                "confirm_password": "NewPass123",
            },
        )
        assert res.status_code == 400
        assert "invalid" in res.json()["detail"].lower() or "expired" in res.json()["detail"].lower()

    def test_reset_password_expired_token_returns_400(self, client):
        """Manually expire the token and verify it is rejected."""
        import hashlib
        import secrets
        from datetime import datetime, timedelta, timezone

        data = unique_user()
        client.post("/api/v1/auth/register", json=data)

        plaintext = secrets.token_urlsafe(32)
        token_hash = hashlib.sha256(plaintext.encode()).hexdigest()

        db = TestingSessionLocal()
        try:
            user = db.query(User).filter(User.email == data["email"]).first()
            user.reset_token = token_hash
            user.reset_token_expires_at = datetime.now(timezone.utc) - timedelta(seconds=1)
            db.commit()
        finally:
            db.close()

        res = client.post(
            "/api/v1/auth/reset-password",
            json={
                "token": plaintext,
                "new_password": "NewPass123",
                "confirm_password": "NewPass123",
            },
        )
        assert res.status_code == 400

    def test_reset_password_mismatch_returns_422(self, client):
        _, token = self._register_and_get_token(client)
        res = client.post(
            "/api/v1/auth/reset-password",
            json={
                "token": token,
                "new_password": "NewPass123",
                "confirm_password": "DifferentPass1",
            },
        )
        assert res.status_code == 422

    def test_reset_password_weak_password_returns_422(self, client):
        _, token = self._register_and_get_token(client)
        res = client.post(
            "/api/v1/auth/reset-password",
            json={
                "token": token,
                "new_password": "alllowercase",
                "confirm_password": "alllowercase",
            },
        )
        assert res.status_code == 422

    def test_reset_password_missing_token_returns_422(self, client):
        res = client.post(
            "/api/v1/auth/reset-password",
            json={
                "new_password": "NewPass123",
                "confirm_password": "NewPass123",
            },
        )
        assert res.status_code == 422


class TestVerifyCode:
    def _register(self, client) -> str:
        data = unique_user()
        assert client.post("/api/v1/auth/register", json=data).status_code == 201
        return data["email"]

    def test_verify_code_success_logs_in(self, client):
        email = self._register(client)
        _set_verification_code(email, "123456")
        res = client.post("/api/v1/auth/verify-code", json={"email": email, "code": "123456"})
        assert res.status_code == 200
        assert "access_token" in res.cookies
        db = TestingSessionLocal()
        try:
            user = db.query(User).filter(User.email == email).first()
            assert user.email_verified is True
            assert user.email_verification_code is None
        finally:
            db.close()

    def test_verify_code_wrong_code_increments_attempts(self, client):
        email = self._register(client)
        _set_verification_code(email, "123456")
        res = client.post("/api/v1/auth/verify-code", json={"email": email, "code": "000000"})
        assert res.status_code == 400
        db = TestingSessionLocal()
        try:
            user = db.query(User).filter(User.email == email).first()
            assert user.email_verification_code_attempts == 1
            assert user.email_verified is False
        finally:
            db.close()

    def test_verify_code_locks_after_max_attempts(self, client):
        email = self._register(client)
        _set_verification_code(email, "123456", attempts=5)
        res = client.post("/api/v1/auth/verify-code", json={"email": email, "code": "123456"})
        assert res.status_code == 429

    def test_verify_code_expired(self, client):
        email = self._register(client)
        _set_verification_code(email, "123456", expires_in_min=-1)
        res = client.post("/api/v1/auth/verify-code", json={"email": email, "code": "123456"})
        assert res.status_code == 400

    def test_verify_code_rejects_non_numeric(self, client):
        email = self._register(client)
        _set_verification_code(email, "123456")
        res = client.post("/api/v1/auth/verify-code", json={"email": email, "code": "abc123"})
        assert res.status_code == 422

    def test_login_unverified_returns_email_for_code_flow(self, client):
        data = unique_user()
        assert client.post("/api/v1/auth/register", json=data).status_code == 201
        res = client.post(
            "/api/v1/auth/login",
            data={"username": data["username"], "password": data["password"]},
        )
        assert res.status_code == 403
        detail = res.json()["detail"]
        assert detail["reason"] == "email_not_verified"
        assert detail["email"] == data["email"]
