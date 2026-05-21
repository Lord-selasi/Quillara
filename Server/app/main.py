from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi.errors import RateLimitExceeded
import redis.asyncio as aioredis
import logging
import sentry_sdk
from sentry_sdk.integrations.fastapi import FastApiIntegration
from sentry_sdk.integrations.sqlalchemy import SqlalchemyIntegration

from app.config import settings

if settings.SENTRY_DSN:
    sentry_sdk.init(
        dsn=settings.SENTRY_DSN,
        integrations=[FastApiIntegration(), SqlalchemyIntegration()],
        traces_sample_rate=0.1,
        environment="development" if settings.DEBUG else "production",
        send_default_pii=False,
    )
from app.api.v1.router import api_router
from arq.connections import create_pool
from app.core.csrf import CSRFMiddleware
from app.core.rate_limiter import limiter, custom_rate_limit_handler
from app.middleware.logging_middleware import LoggingMetricsMiddleware
from app.worker import parse_redis_settings

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    redis_client = aioredis.from_url(
        settings.REDIS_URL,
        encoding="utf-8",
        decode_responses=True,
    )
    await redis_client.ping()
    logger.info("Redis connection established")
    _app.state.redis = redis_client

    arq_pool = await create_pool(parse_redis_settings(settings.REDIS_URL))
    _app.state.arq_pool = arq_pool
    logger.info("ARQ pool created")

    logger.info("%s starting up (debug=%s)", settings.APP_NAME, settings.DEBUG)

    yield

    await arq_pool.aclose()
    await redis_client.aclose()
    logger.info("%s shutting down", settings.APP_NAME)


app = FastAPI(
    title=settings.APP_NAME,
    description="AI-powered study material processor",
    version="1.0.0",
    docs_url="/api/docs" if settings.DEBUG else None,
    redoc_url="/api/redoc" if settings.DEBUG else None,
    lifespan=lifespan,
)

# Build allowed origins: static list + production frontend URL if configured
_allowed_origins = list(settings.ALLOWED_ORIGINS)
if settings.FRONTEND_URL and settings.FRONTEND_URL not in _allowed_origins:
    _allowed_origins.append(settings.FRONTEND_URL)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, custom_rate_limit_handler)
app.add_middleware(LoggingMetricsMiddleware)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "HEAD", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization", "X-CSRF-Token"],
)
app.add_middleware(CSRFMiddleware)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["X-XSS-Protection"] = "1; mode=block"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    response.headers["Cross-Origin-Opener-Policy"] = "same-origin"
    response.headers["Cross-Origin-Resource-Policy"] = "same-origin"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; "
        "script-src 'self'; "
        "style-src 'self' 'unsafe-inline'; "  # tighten to hashes/nonces once frontend is audited
        "img-src 'self' data:; "
        "connect-src 'self'; "
        "object-src 'none'; "
        "base-uri 'self'; "
        "form-action 'self'; "
        "frame-ancestors 'none';"
    )
    if settings.COOKIE_SECURE:
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return response


app.include_router(api_router, prefix=settings.API_V1_PREFIX)


@app.api_route("/", methods=["GET", "HEAD"])
async def root():
    return {
        "message": f"Welcome to {settings.APP_NAME}",
        "docs": "/api/docs",
        "version": "1.0.0",
    }


@app.api_route("/healthz", methods=["GET", "HEAD"])
async def liveness():
    """Liveness probe — returns 200 if the process is running."""
    return {"status": "ok"}


@app.api_route("/readyz", methods=["GET", "HEAD"])
async def readiness(request: Request):
    """Readiness probe — checks DB and Redis connectivity."""
    from app.db.session import SessionLocal
    errors: list[str] = []

    try:
        db = SessionLocal()
        try:
            db.execute(__import__("sqlalchemy").text("SELECT 1"))
        finally:
            db.close()
    except Exception:
        errors.append("db")

    try:
        await request.app.state.redis.ping()
    except Exception:
        errors.append("redis")

    if errors:
        return JSONResponse({"status": "degraded", "errors": errors}, status_code=503)
    return {"status": "ok"}
