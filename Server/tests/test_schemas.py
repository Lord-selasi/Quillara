import pytest
from pydantic import ValidationError

from app.schemas.user import UserCreate, ChangePassword


class TestUserCreate:
    def test_valid_payload(self):
        user = UserCreate(email="user@example.com", username="validuser", password="Secret12")
        assert user.email == "user@example.com"
        assert user.username == "validuser"

    def test_invalid_email(self):
        with pytest.raises(ValidationError):
            UserCreate(email="not-an-email", username="validuser", password="Secret1")

    def test_username_too_short(self):
        with pytest.raises(ValidationError):
            UserCreate(email="user@example.com", username="ab", password="Secret1")

    def test_username_too_long(self):
        with pytest.raises(ValidationError):
            UserCreate(email="user@example.com", username="a" * 51, password="Secret1")

    def test_username_rejects_special_characters(self):
        with pytest.raises(ValidationError):
            UserCreate(email="user@example.com", username="bad name!", password="Secret1")

    def test_username_rejects_spaces(self):
        with pytest.raises(ValidationError):
            UserCreate(email="user@example.com", username="bad name", password="Secret1")

    def test_username_allows_underscores_and_hyphens(self):
        user = UserCreate(email="user@example.com", username="good_user-name", password="Secret12")
        assert user.username == "good_user-name"

    def test_password_too_short(self):
        with pytest.raises(ValidationError):
            UserCreate(email="user@example.com", username="validuser", password="Sh0rt")

    def test_password_too_long(self):
        with pytest.raises(ValidationError):
            UserCreate(email="user@example.com", username="validuser", password="A1" + "a" * 71)

    def test_password_missing_digit(self):
        with pytest.raises(ValidationError):
            UserCreate(email="user@example.com", username="validuser", password="NoDigitsHere")

    def test_password_missing_letter(self):
        with pytest.raises(ValidationError):
            UserCreate(email="user@example.com", username="validuser", password="12345678")


class TestChangePassword:
    def test_valid_payload(self):
        cp = ChangePassword(
            old_password="OldPass1",
            new_password="NewPass1",
            confirm_password="NewPass1",
        )
        assert cp.new_password == "NewPass1"

    def test_old_password_too_short(self):
        with pytest.raises(ValidationError):
            ChangePassword(
                old_password="short",
                new_password="NewPass1",
                confirm_password="NewPass1",
            )

    def test_passwords_do_not_match(self):
        with pytest.raises(ValidationError):
            ChangePassword(
                old_password="OldPass1",
                new_password="NewPass1",
                confirm_password="DifferentPass1",
            )

    def test_new_password_missing_digit(self):
        with pytest.raises(ValidationError):
            ChangePassword(
                old_password="OldPass1",
                new_password="NoDigitsHere",
                confirm_password="NoDigitsHere",
            )

    def test_new_password_missing_letter(self):
        with pytest.raises(ValidationError):
            ChangePassword(
                old_password="OldPass1",
                new_password="12345678",
                confirm_password="12345678",
            )
