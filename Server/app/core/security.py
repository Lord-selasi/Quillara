from __future__ import annotations

import hashlib
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional

import jwt
from jwt.exceptions import InvalidTokenError
from fastapi import Depends, HTTPException, Request, status
from passlib.context import CryptContext
from sqlalchemy.orm import Session

from app.config import settings
from app.db.session import get_db
from app.models.user import User
from app.schemas.user import TokenData

pwd_context = CryptContext(
    schemes=["argon2"],
    deprecated="auto",
    argon2__type="id",
    argon2__time_cost=2,
    argon2__memory_cost=102400,
    argon2__parallelism=2,  # reduced from 8 — avoids thread contention on 1-2 vCPU containers
)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)


def get_password_hash(password: str) -> str:
    return pwd_context.hash(password)


def generate_verification_code() -> str:
    """Cryptographically random 6-digit numeric code (zero-padded)."""
    return f"{secrets.randbelow(1_000_000):06d}"


def hash_verification_code(code: str) -> str:
    """SHA-256 of a verification code — stored at rest so a DB leak can't reuse it."""
    return hashlib.sha256(code.encode()).hexdigest()


def create_access_token(
    data: dict,
    expires_delta: Optional[timedelta] = None,
    token_version: Optional[int] = None,
) -> str:
    payload = data.copy()
    expire = datetime.now(timezone.utc) + (expires_delta or timedelta(minutes=15))
    payload.update({
        "exp": expire,
        "jti": secrets.token_hex(16),
    })
    if token_version is not None:
        payload["tv"] = token_version
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


_JWT_DENYLIST_PREFIX = "jwt:blocked:"


async def get_current_user(
    request: Request,
    db: Session = Depends(get_db),
) -> User:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )

    # Cookie is the primary auth mechanism; Authorization header is a fallback
    # for API clients that don't support cookies.
    token = request.cookies.get("access_token")
    if not token:
        auth_header = request.headers.get("Authorization", "")
        if auth_header.startswith("Bearer "):
            token = auth_header[7:]

    if not token:
        raise credentials_exception

    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        user_id: str = payload.get("sub")
        if user_id is None:
            raise credentials_exception
        user_id = int(user_id)
    except (InvalidTokenError, ValueError, TypeError):
        raise credentials_exception

    # Check denylist — only for tokens that carry a jti.
    jti: str | None = payload.get("jti")
    if jti:
        redis = getattr(request.app.state, "redis", None)
        if redis:
            try:
                if await redis.exists(f"{_JWT_DENYLIST_PREFIX}{jti}"):
                    raise credentials_exception
            except HTTPException:
                raise
            except Exception:
                pass  # Redis unavailable — fail open rather than lock out all users

    user = db.query(User).filter(User.id == user_id).first()
    if user is None:
        raise credentials_exception

    if not user.is_active:
        raise credentials_exception

    # Token version check — invalidates all tokens issued before a password change/reset.
    # Tokens without "tv" claim (e.g. test tokens) skip this check for backwards compat.
    tv = payload.get("tv")
    if tv is not None and tv != user.token_version:
        raise credentials_exception

    return user


async def get_current_admin(
    current_user: User = Depends(get_current_user),
) -> User:
    if not current_user.is_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required",
        )
    return current_user


async def revoke_token_from_request(request: Request) -> None:
    """Extract the JWT from the request cookie and add its jti to the Redis denylist."""
    token = request.cookies.get("access_token")
    if not token:
        return
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        jti = payload.get("jti")
        exp = payload.get("exp")
        if not jti or not exp:
            return
        remaining = int(exp - datetime.now(timezone.utc).timestamp())
        if remaining <= 0:
            return
        redis = getattr(request.app.state, "redis", None)
        if redis:
            await redis.setex(f"{_JWT_DENYLIST_PREFIX}{jti}", remaining, "1")
    except Exception:
        pass  # Best-effort — cookie deletion still proceeds
