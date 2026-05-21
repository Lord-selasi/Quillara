from __future__ import annotations

import hmac
import logging
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse

logger = logging.getLogger(__name__)

_SAFE_METHODS = frozenset({"GET", "HEAD", "OPTIONS", "TRACE"})

# Pre-auth endpoints have no session cookie yet, so double-submit CSRF doesn't
# apply. They're unauthenticated and protected by rate limiting; skip CSRF entirely.
_CSRF_EXEMPT_PATHS = frozenset({
    "/api/v1/auth/login",
    "/api/v1/auth/register",
    "/api/v1/auth/forgot-password",
    "/api/v1/auth/reset-password",
})

_FORBIDDEN = JSONResponse({"detail": "Forbidden"}, status_code=403)


class CSRFMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        if request.method in _SAFE_METHODS:
            return await call_next(request)

        if request.url.path in _CSRF_EXEMPT_PATHS:
            return await call_next(request)

        # Bearer-token requests are not vulnerable to CSRF (JS can't set custom
        # headers cross-origin), so skip the double-submit check for them.
        if request.headers.get("Authorization", "").startswith("Bearer "):
            return await call_next(request)

        # No session cookie present → not an authenticated cookie session.
        # Let the request through so the auth dependency can return 401.
        if "access_token" not in request.cookies:
            return await call_next(request)

        # Cookie-authenticated request: enforce double-submit CSRF check.
        cookie_token = request.cookies.get("csrf_token")
        header_token = request.headers.get("X-CSRF-Token")

        if not cookie_token or not header_token:
            logger.warning(
                "CSRF double-submit check failed on %s %s — cookie_present=%s header_present=%s origin=%s",
                request.method,
                request.url.path,
                bool(cookie_token),
                bool(header_token),
                request.headers.get("Origin", "<none>"),
            )
            return _FORBIDDEN

        # Constant-time comparison prevents timing-based token enumeration.
        if not hmac.compare_digest(cookie_token, header_token):
            logger.warning(
                "CSRF token mismatch on %s %s origin=%s",
                request.method,
                request.url.path,
                request.headers.get("Origin", "<none>"),
            )
            return _FORBIDDEN

        return await call_next(request)
