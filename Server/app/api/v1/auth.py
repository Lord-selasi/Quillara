import asyncio
import hashlib
import secrets
import time
from datetime import timedelta, datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.user import User
from app.schemas.user import UserCreate, UserResponse, ChangePassword, ForgotPassword, ResetPassword, ResendVerification, VerifyCode
from app.core.security import (
    get_password_hash,
    verify_password,
    create_access_token,
    get_current_user,
    revoke_token_from_request,
    generate_verification_code,
    hash_verification_code,
)
from app.core.rate_limiter import login_rate_limit, register_rate_limit, forgot_rate_limit, verify_code_rate_limit
from app.config import settings

router = APIRouter()

# Minimum response time for forgot-password to prevent email enumeration via timing.
_FORGOT_PASSWORD_MIN_LATENCY = 0.25


def _issue_auth_cookies(response: Response, user: User) -> None:
    """Set the access_token (HttpOnly) + csrf_token cookies for an authenticated session."""
    access_token = create_access_token(
        data={"sub": str(user.id), "username": user.username},
        expires_delta=timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES),
        token_version=user.token_version,
    )
    cookie_max_age = settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60
    response.set_cookie(
        key="access_token", value=access_token, httponly=True,
        secure=settings.COOKIE_SECURE, samesite="lax", path="/",
        max_age=cookie_max_age, domain=settings.COOKIE_DOMAIN,
    )
    response.set_cookie(
        key="csrf_token", value=secrets.token_urlsafe(32), httponly=False,
        secure=settings.COOKIE_SECURE, samesite="lax", path="/",
        max_age=cookie_max_age, domain=settings.COOKIE_DOMAIN,
    )


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED,
             dependencies=[Depends(register_rate_limit)])
async def register(request: Request, user_data: UserCreate, db: Session = Depends(get_db)):
    # Pre-check for cleaner error messages (still protected by unique constraint below)
    if db.query(User).filter(User.email == user_data.email).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Account already exists")
    if db.query(User).filter(User.username == user_data.username).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Account already exists")

    verification_token = secrets.token_urlsafe(32)
    code = generate_verification_code()
    now = datetime.now(timezone.utc)
    new_user = User(
        email=user_data.email,
        username=user_data.username,
        hashed_password=get_password_hash(user_data.password),
        email_verified=False,
        email_verification_token=verification_token,
        email_verification_token_expires_at=now + timedelta(
            minutes=settings.EMAIL_VERIFICATION_EXPIRE_MINUTES
        ),
        email_verification_code=hash_verification_code(code),
        email_verification_code_expires_at=now + timedelta(
            minutes=settings.EMAIL_VERIFICATION_CODE_EXPIRE_MINUTES
        ),
    )
    db.add(new_user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Account already exists")
    db.refresh(new_user)

    verification_url = f"{settings.FRONTEND_URL}/verify-email?token={verification_token}"
    arq_pool = request.app.state.arq_pool
    await arq_pool.enqueue_job(
        "send_verification_email",
        new_user.email,
        new_user.username,
        verification_url,
        code,
    )

    return new_user


@router.post("/login", dependencies=[Depends(login_rate_limit)])
async def login(
    response: Response,
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db),
):
    if not form_data.username or not form_data.password:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Username and password are required",
        )
    if len(form_data.username) > 255 or len(form_data.password) > 72:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Invalid credentials",
        )

    user = db.query(User).filter(
        (User.email == form_data.username) | (User.username == form_data.username)
    ).first()

    # Check active status before password verification — but use the same error
    # message to avoid revealing whether the account exists or is disabled.
    if not user or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email/username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not verify_password(form_data.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email/username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not user.email_verified:
        # Password already verified, so returning the user's own email is safe
        # (not enumeration) and lets the client route straight to code entry.
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"reason": "email_not_verified", "email": user.email},
        )

    _issue_auth_cookies(response, user)
    return {"message": "Login successful"}


@router.post("/logout")
async def logout(request: Request, response: Response):
    await revoke_token_from_request(request)
    response.delete_cookie(key="access_token", httponly=True, secure=settings.COOKIE_SECURE, samesite="lax", path="/", domain=settings.COOKIE_DOMAIN)
    response.delete_cookie(key="csrf_token", httponly=False, secure=settings.COOKIE_SECURE, samesite="lax", path="/", domain=settings.COOKIE_DOMAIN)
    return {"message": "Logged out successfully"}


@router.post("/change-password")
async def change_password(
    request: Request,
    password_data: ChangePassword,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(password_data.old_password, current_user.hashed_password):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Incorrect old password")

    if password_data.old_password == password_data.new_password:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="New password must be different from old password")

    current_user.hashed_password = get_password_hash(password_data.new_password)
    current_user.reset_token = None
    current_user.reset_token_expires_at = None
    # Increment token_version to invalidate ALL existing sessions across all devices.
    current_user.token_version = (current_user.token_version or 0) + 1
    db.commit()

    # Also denylist the current token for immediate revocation.
    await revoke_token_from_request(request)

    return {"message": "Password changed successfully", "status": "success"}


@router.get("/me", response_model=UserResponse)
async def get_current_user_info(current_user: User = Depends(get_current_user)):
    return current_user


@router.post("/forgot-password", status_code=status.HTTP_202_ACCEPTED,
             dependencies=[Depends(forgot_rate_limit)])
async def forgot_password(
    data: ForgotPassword,
    request: Request,
    db: Session = Depends(get_db),
):
    _start = time.monotonic()

    user = db.query(User).filter(User.email == data.email).first()

    if user and user.is_active:
        token = secrets.token_urlsafe(32)
        user.reset_token = hashlib.sha256(token.encode()).hexdigest()
        user.reset_token_expires_at = datetime.now(timezone.utc) + timedelta(
            minutes=settings.RESET_TOKEN_EXPIRE_MINUTES
        )
        db.commit()

        reset_url = f"{settings.FRONTEND_URL}/reset-password?token={token}"
        arq_pool = request.app.state.arq_pool
        await arq_pool.enqueue_job(
            "send_password_reset_email",
            user.email,
            user.username,
            reset_url,
        )

    # Constant-time response: equalize latency for known vs unknown emails
    # to prevent enumeration via response timing.
    elapsed = time.monotonic() - _start
    await asyncio.sleep(max(0.0, _FORGOT_PASSWORD_MIN_LATENCY - elapsed))

    return {"message": "If that email is registered, a reset link has been sent."}


@router.post("/reset-password", status_code=status.HTTP_200_OK,
             dependencies=[Depends(forgot_rate_limit)])
async def reset_password(
    data: ResetPassword,
    db: Session = Depends(get_db),
):
    token_hash = hashlib.sha256(data.token.encode()).hexdigest()
    user = db.query(User).filter(User.reset_token == token_hash).first()

    if not user or user.reset_token_expires_at is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or expired reset token.")

    expires_at = user.reset_token_expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)

    if datetime.now(timezone.utc) > expires_at:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or expired reset token.")

    user.hashed_password = get_password_hash(data.new_password)
    user.reset_token = None
    user.reset_token_expires_at = None
    # Increment token_version to invalidate ALL existing sessions — prevents
    # an attacker who initiated the reset from keeping their stolen session.
    user.token_version = (user.token_version or 0) + 1
    db.commit()

    return {"message": "Password reset successfully. You can now log in."}


@router.get("/verify-email", status_code=status.HTTP_200_OK)
async def verify_email(token: str, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email_verification_token == token).first()

    if not user or user.email_verification_token_expires_at is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or expired verification link.")

    expires_at = user.email_verification_token_expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)

    if datetime.now(timezone.utc) > expires_at:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or expired verification link.")

    user.email_verified = True
    user.email_verification_token = None
    user.email_verification_token_expires_at = None
    db.commit()

    return {"message": "Email verified successfully. You can now log in."}


@router.post("/verify-code")
async def verify_code(
    data: VerifyCode,
    response: Response,
    db: Session = Depends(get_db),
    _: None = Depends(verify_code_rate_limit),
):
    """Verify a 6-digit code and log the user in on success."""
    invalid = HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or expired code.")
    user = db.query(User).filter(User.email == data.email).first()
    if not user or not user.is_active or user.email_verified or not user.email_verification_code:
        raise invalid

    expires_at = user.email_verification_code_expires_at
    if expires_at and expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if not expires_at or datetime.now(timezone.utc) > expires_at:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Code expired. Request a new one.")

    if user.email_verification_code_attempts >= settings.EMAIL_VERIFICATION_MAX_ATTEMPTS:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many attempts. Request a new code.",
        )

    if not secrets.compare_digest(hash_verification_code(data.code), user.email_verification_code):
        user.email_verification_code_attempts += 1
        db.commit()
        raise invalid

    # Success — verify, clear code + link, and log in
    user.email_verified = True
    user.email_verification_code = None
    user.email_verification_code_expires_at = None
    user.email_verification_code_attempts = 0
    user.email_verification_token = None
    user.email_verification_token_expires_at = None
    db.commit()

    _issue_auth_cookies(response, user)
    return {"message": "Email verified."}


@router.post("/resend-verification", status_code=status.HTTP_202_ACCEPTED,
             dependencies=[Depends(forgot_rate_limit)])
async def resend_verification(
    data: ResendVerification,
    request: Request,
    db: Session = Depends(get_db),
):
    _start = time.monotonic()

    user = db.query(User).filter(User.email == data.email).first()

    if user and user.is_active and not user.email_verified:
        now = datetime.now(timezone.utc)
        expires_at = user.email_verification_token_expires_at
        if expires_at and expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)

        if user.email_verification_token and expires_at and expires_at > now:
            # Reuse existing token — old email links remain valid
            verification_token = user.email_verification_token
        else:
            # Expired or missing — generate a new one
            verification_token = secrets.token_urlsafe(32)
            user.email_verification_token = verification_token
            user.email_verification_token_expires_at = now + timedelta(
                minutes=settings.EMAIL_VERIFICATION_EXPIRE_MINUTES
            )

        # Always issue a fresh 6-digit code and reset the attempt counter.
        code = generate_verification_code()
        user.email_verification_code = hash_verification_code(code)
        user.email_verification_code_expires_at = now + timedelta(
            minutes=settings.EMAIL_VERIFICATION_CODE_EXPIRE_MINUTES
        )
        user.email_verification_code_attempts = 0
        db.commit()

        verification_url = f"{settings.FRONTEND_URL}/verify-email?token={verification_token}"
        arq_pool = request.app.state.arq_pool
        await arq_pool.enqueue_job(
            "send_verification_email",
            user.email,
            user.username,
            verification_url,
            code,
        )

    # Constant-time response to prevent email enumeration.
    elapsed = time.monotonic() - _start
    await asyncio.sleep(max(0.0, _FORGOT_PASSWORD_MIN_LATENCY - elapsed))

    return {"message": "If that email is registered and unverified, a new verification link has been sent."}
