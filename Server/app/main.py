from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from slowapi.errors import RateLimitExceeded
import redis.asyncio as aioredis
import logging

from app.config import settings
from app.api.v1.router import api_router
from arq.connections import create_pool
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
    # Connect to Redis — fail fast on startup if misconfigured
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

    logger.info(f"{settings.APP_NAME} starting up...")
    logger.info(f"Debug mode: {settings.DEBUG}")

    yield

    await arq_pool.aclose()
    await redis_client.aclose()
    logger.info("Redis connection closed")
    logger.info(f"{settings.APP_NAME} shutting down...")


app = FastAPI(
    title=settings.APP_NAME,
    description="AI-powered study material processor",
    version="1.0.0",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    lifespan=lifespan,
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, custom_rate_limit_handler)
app.add_middleware(LoggingMetricsMiddleware)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "HEAD", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)

app.include_router(api_router, prefix=settings.API_V1_PREFIX)


@app.api_route("/", methods=["GET", "HEAD"])
async def root():
    return {
        "message": f"Welcome to {settings.APP_NAME}",
        "docs": "/api/docs",
        "version": "1.0.0"
    }
