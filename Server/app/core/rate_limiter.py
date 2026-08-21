import os
import time

from slowapi import Limiter
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded
from fastapi import Depends, Request, HTTPException, status
from fastapi.responses import JSONResponse
import logging

from app.config import settings

logger = logging.getLogger(__name__)


def get_identifier(request: Request) -> str:
    return get_remote_address(request)


# Global slowapi limiter (used for non-login routes)
limiter = Limiter(
    key_func=get_identifier,
    enabled=settings.RATE_LIMIT_ENABLED
)


def custom_rate_limit_handler(request: Request, exc: RateLimitExceeded) -> JSONResponse:
    logger.warning(
        f"Rate limit exceeded for {get_identifier(request)} on {request.url.path}"
    )

    retry_after = exc.retry_after if hasattr(exc, 'retry_after') else 60

    response = JSONResponse(
        status_code=429,
        content={
            "error": "rate_limit_exceeded",
            "message": f"Too many requests. Please try again in {retry_after} seconds.",
            "retry_after": retry_after,
            "limit": exc.detail if hasattr(exc, 'detail') else "Rate limit exceeded"
        }
    )
    response.headers["Retry-After"] = str(retry_after)
    response.headers["X-RateLimit-Limit"] = str(getattr(exc, 'limit', 'unknown'))
    response.headers["X-RateLimit-Remaining"] = "0"

    return response


class SlidingWindowLogLimiter:
    """
    Sliding Window Log rate limiter backed by a Redis sorted set.

    Each key (IP) maps to a Redis sorted set where:
      - member = unique request identifier
      - score  = Unix timestamp (float)

    On each request (atomic pipeline):
      1. ZREMRANGEBYSCORE — evict all members outside the current window.
      2. ZADD             — record this request.
      3. ZCARD            — count requests now in the window (including this one).
      4. EXPIRE           — reset TTL so the key self-cleans.

    If count > max_requests the request is rejected and the member is removed.

    Time complexity : O(log n + m) per request (n = set size, m = evicted entries).
    Space complexity: O(k * max_requests) where k = number of unique IPs.

    Atomicity: the pipeline runs as a MULTI/EXEC transaction, so no request can
    slip between eviction and the cardinality check.

    Fail-open: if Redis is unreachable the request is allowed and the error is
    logged — login authentication still rejects invalid credentials.
    """

    def __init__(self, max_requests: int, window_seconds: int, namespace: str = "login"):
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self.namespace = namespace

    async def check(self, key: str, redis) -> tuple[bool, int]:
        """
        Returns (allowed, retry_after_seconds).
        retry_after is 0 when the request is allowed.
        """
        now = time.time()
        window_start = now - self.window_seconds
        redis_key = f"swl:{self.namespace}:{key}"
        # Unique member prevents score collisions under high concurrency
        member = f"{now:.6f}-{os.urandom(4).hex()}"

        try:
            async with redis.pipeline(transaction=True) as pipe:
                pipe.zremrangebyscore(redis_key, 0, window_start)
                pipe.zadd(redis_key, {member: now})
                pipe.zcard(redis_key)
                pipe.expire(redis_key, self.window_seconds)
                results = await pipe.execute()

            count = results[2]  # cardinality after eviction + this request

            if count > self.max_requests:
                # Undo the add — this request is rejected
                await redis.zrem(redis_key, member)

                oldest = await redis.zrange(redis_key, 0, 0, withscores=True)
                if oldest:
                    retry_after = int(oldest[0][1] + self.window_seconds - now) + 1
                else:
                    retry_after = self.window_seconds

                return False, retry_after

            return True, 0

        except Exception as exc:
            # Fail open: Redis unavailable should not lock out all users
            logger.error(f"Redis rate limiter error for key {key}: {exc}")
            return True, 0


# Module-level instance — holds only config, not a Redis connection
_login_limiter = SlidingWindowLogLimiter(
    max_requests=settings.LOGIN_RATE_LIMIT_REQUESTS,
    window_seconds=settings.LOGIN_RATE_LIMIT_WINDOW_SECONDS,
)


async def login_rate_limit(request: Request) -> None:
    """FastAPI dependency — enforces sliding window log rate limit on login."""
    redis = request.app.state.redis
    key = get_identifier(request)
    allowed, retry_after = await _login_limiter.check(key, redis)

    if not allowed:
        logger.warning(f"Login rate limit exceeded for {key}")
        from app.core.metrics import metrics_collector
        await metrics_collector.increment_rate_limit_hits()
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Too many login attempts. Try again in {retry_after} seconds.",
            headers={
                "Retry-After": str(retry_after),
                "X-RateLimit-Limit": str(_login_limiter.max_requests),
                "X-RateLimit-Remaining": "0",
            }
        )


_register_limiter = SlidingWindowLogLimiter(
    max_requests=5,
    window_seconds=3600,
    namespace="register",
)

_forgot_limiter = SlidingWindowLogLimiter(
    max_requests=5,
    window_seconds=3600,
    namespace="forgot",
)

_verify_code_limiter = SlidingWindowLogLimiter(
    max_requests=15,
    window_seconds=600,
    namespace="verify_code",
)


async def register_rate_limit(request: Request) -> None:
    redis = request.app.state.redis
    key = get_identifier(request)
    allowed, retry_after = await _register_limiter.check(key, redis)
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Too many registration attempts. Try again in {retry_after} seconds.",
            headers={"Retry-After": str(retry_after)},
        )


async def forgot_rate_limit(request: Request) -> None:
    redis = request.app.state.redis
    key = get_identifier(request)
    allowed, retry_after = await _forgot_limiter.check(key, redis)
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Too many requests. Try again in {retry_after} seconds.",
            headers={"Retry-After": str(retry_after)},
        )


async def verify_code_rate_limit(request: Request) -> None:
    redis = request.app.state.redis
    key = get_identifier(request)
    allowed, retry_after = await _verify_code_limiter.check(key, redis)
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Too many attempts. Try again in {retry_after} seconds.",
            headers={"Retry-After": str(retry_after)},
        )


# Per-user upload rate limiters — keyed on user_id, tiered by is_premium
_upload_limiter_free = SlidingWindowLogLimiter(
    max_requests=settings.FREE_TIER_UPLOAD_RATE_REQUESTS,
    window_seconds=settings.UPLOAD_RATE_WINDOW_SECONDS,
    namespace="upload",
)
_upload_limiter_premium = SlidingWindowLogLimiter(
    max_requests=settings.PREMIUM_TIER_UPLOAD_RATE_REQUESTS,
    window_seconds=settings.UPLOAD_RATE_WINDOW_SECONDS,
    namespace="upload",
)


def _make_upload_rate_limit():
    """
    Returns the real upload_rate_limit dependency after all modules are loaded.
    Defined as a factory to avoid circular imports at module load time.
    """
    from app.core.security import get_current_user
    from app.models.user import User

    async def _upload_rate_limit(
        request: Request,
        current_user: User = Depends(get_current_user),
    ) -> None:
        """
        FastAPI dependency — per-user sliding-window upload rate limit.
        Tiered: free users get FREE_TIER_UPLOAD_RATE_REQUESTS/hour,
        premium users get PREMIUM_TIER_UPLOAD_RATE_REQUESTS/hour.
        """
        limiter = (
            _upload_limiter_premium if current_user.is_premium else _upload_limiter_free
        )
        redis = request.app.state.redis
        allowed, retry_after = await limiter.check(str(current_user.id), redis)

        if not allowed:
            limit = (
                settings.PREMIUM_TIER_UPLOAD_RATE_REQUESTS
                if current_user.is_premium
                else settings.FREE_TIER_UPLOAD_RATE_REQUESTS
            )
            logger.warning(f"Upload rate limit exceeded for user_id={current_user.id}")
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=(
                    f"Upload limit reached. You can upload {limit} files per hour. "
                    f"Try again in {retry_after} seconds."
                ),
                headers={
                    "Retry-After": str(retry_after),
                    "X-RateLimit-Limit": str(limit),
                    "X-RateLimit-Remaining": "0",
                },
            )

    return _upload_rate_limit


# Resolved at first import of this name — avoids circular import at module level
upload_rate_limit = _make_upload_rate_limit()
