import pytest
from tests.conftest import unique_user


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
        # Second attempt with same email but different username
        import uuid
        duplicate = {**data, "username": f"other_{uuid.uuid4().hex[:6]}"}
        res = client.post("/api/v1/auth/register", json=duplicate)
        assert res.status_code == 400
        assert "Email" in res.json()["detail"]

    def test_register_duplicate_username(self, client):
        data = unique_user()
        client.post("/api/v1/auth/register", json=data)
        import uuid
        duplicate = {**data, "email": f"other_{uuid.uuid4().hex[:6]}@test.com"}
        res = client.post("/api/v1/auth/register", json=duplicate)
        assert res.status_code == 400
        assert "Username" in res.json()["detail"]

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
        body = res.json()
        assert "access_token" in body
        assert body["token_type"] == "bearer"

    def test_login_with_email(self, client, registered_user):
        res = client.post(
            "/api/v1/auth/login",
            data={"username": registered_user["email"], "password": registered_user["password"]},
            headers={"Content-Type": "application/x-www-form-urlencoded"},
        )
        assert res.status_code == 200
        assert "access_token" in res.json()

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
        # Create a fresh user to avoid interfering with shared auth_headers
        data = unique_user()
        client.post("/api/v1/auth/register", json=data)

        login_res = client.post(
            "/api/v1/auth/login",
            data={"username": data["username"], "password": data["password"]},
            headers={"Content-Type": "application/x-www-form-urlencoded"},
        )
        token = login_res.json()["access_token"]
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
    def test_metrics_requires_auth(self, client):
        res = client.get("/api/v1/admin/metrics")
        assert res.status_code == 401

    def test_metrics_returns_expected_shape(self, client, auth_headers):
        res = client.get("/api/v1/admin/metrics", headers=auth_headers)
        assert res.status_code == 200
        body = res.json()
        assert "total_requests" in body
        assert "uptime_seconds" in body
        assert "status_codes" in body
        assert "endpoints" in body
        assert "recent_errors" in body
        assert "rate_limit_hits" in body
