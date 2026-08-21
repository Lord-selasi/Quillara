from pydantic import Field, field_validator
from pydantic_settings import BaseSettings
from typing import List, Optional

class Settings(BaseSettings):

    # App Info
    APP_NAME: str = "Quillara API"
    DEBUG: bool = False
    API_V1_PREFIX: str = "/api/v1"

    # Security
    SECRET_KEY: str
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    COOKIE_SECURE: bool = True  # Default True; override to False in local dev only
    COOKIE_DOMAIN: Optional[str] = None  # e.g. ".quillara.org" in production

    @field_validator("SECRET_KEY")
    @classmethod
    def secret_key_must_be_strong(cls, v: str) -> str:
        if len(v) < 32:
            raise ValueError("SECRET_KEY must be at least 32 characters")
        return v

    # Database
    DATABASE_URL: str

    # CORS
    ALLOWED_ORIGINS: List[str] = [
        "http://localhost:3000",
        "http://localhost:5173",
        "http://127.0.0.1:3000",
        "http://127.0.0.1:5173",
    ]

    # Redis
    REDIS_URL: str = "redis://localhost:6379/0"

    # Rate Limiting Configuration
    RATE_LIMIT_ENABLED: bool = True
    RATE_LIMIT_STORAGE: str = "redis"

    # Global rate limits
    GLOBAL_RATE_LIMIT: str = "60/minute"

    # Authentication rate limits (slowapi string format)
    LOGIN_RATE_LIMIT: str = "5/15minutes"
    REGISTER_RATE_LIMIT: str = "3/hour"

    # Sliding window log config for login (keep in sync with LOGIN_RATE_LIMIT)
    LOGIN_RATE_LIMIT_REQUESTS: int = 5
    LOGIN_RATE_LIMIT_WINDOW_SECONDS: int = 900  # 15 minutes

    # Observability
    SENTRY_DSN: Optional[str] = None

    # Email (Resend)
    RESEND_API_KEY: str = ""
    EMAIL_FROM: str = "noreply@quillara.org"
    EMAIL_FROM_NAME: str = "Quillara"

    # Frontend base URL (used in reset email links)
    FRONTEND_URL: str = "http://localhost:5173"

    # Password reset token TTL
    RESET_TOKEN_EXPIRE_MINUTES: int = 30

    # Email verification token TTL
    EMAIL_VERIFICATION_EXPIRE_MINUTES: int = 24 * 60  # 24 hours (link)
    # 6-digit code verification
    EMAIL_VERIFICATION_CODE_EXPIRE_MINUTES: int = 10
    EMAIL_VERIFICATION_MAX_ATTEMPTS: int = 5

    # Upload limits (total document count per user)
    FREE_TIER_UPLOAD_LIMIT: int = Field(default=5, gt=0)
    PREMIUM_TIER_UPLOAD_LIMIT: int = Field(default=50, gt=0)

    # Upload rate limits (requests per hour, sliding window)
    FREE_TIER_UPLOAD_RATE_REQUESTS: int = Field(default=3, gt=0)
    PREMIUM_TIER_UPLOAD_RATE_REQUESTS: int = Field(default=10, gt=0)
    UPLOAD_RATE_WINDOW_SECONDS: int = 3600  # 1 hour

    # File upload constraints
    MAX_UPLOAD_SIZE_BYTES: int = 25 * 1024 * 1024  # 25 MB
    ALLOWED_MIME_TYPES: List[str] = [
        "application/pdf",
        "text/plain",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ]
    ALLOWED_EXTENSIONS: List[str] = [".pdf", ".txt", ".docx"]

    # Cloudflare R2 (S3-compatible)
    R2_ACCOUNT_ID: str = ""
    R2_ACCESS_KEY_ID: str = ""
    R2_SECRET_ACCESS_KEY: str = ""
    R2_BUCKET_NAME: str = "quillara-uploads"
    # Presigned URL TTL in seconds (1 hour)
    R2_PRESIGNED_URL_EXPIRES: int = 3600

    # ClamAV
    CLAMAV_ENABLED: bool = True  # Set False in local dev where clamd is not running
    CLAMAV_HOST: str = "localhost"
    CLAMAV_PORT: int = 3310

    # Stripe billing
    STRIPE_SECRET_KEY: str = ""
    STRIPE_WEBHOOK_SECRET: str = ""
    STRIPE_PRO_PRICE_ID: str = ""  # Price ID for the Pro monthly plan

    # Free tier chat session limit (resets monthly)
    FREE_TIER_CHAT_SESSIONS_PER_MONTH: int = Field(default=10, gt=0)

    # Semantic Scholar (optional — public API works without a key; key raises rate limits)
    SEMANTIC_SCHOLAR_API_KEY: str = ""

    # Anthropic
    ANTHROPIC_API_KEY: str = ""
    CHAT_MODEL: str = "claude-haiku-4-5"
    # Max prior messages sent as conversation history in chat requests
    CHAT_HISTORY_LIMIT: int = 20
    # Number of chunks retrieved per RAG query
    RAG_TOP_K: int = 8

    # Processing
    EMBEDDING_MODEL: str = "all-MiniLM-L6-v2"
    EMBEDDING_DIM: int = 384
    SUMMARY_MODEL: str = "claude-haiku-4-5"
    # Max chars of section text sent to the LLM for summarization (~1400 words)
    SUMMARY_MAX_CHARS: int = 8000
    # Semantic chunking: sentences where cosine distance exceeds this percentile are breakpoints
    CHUNK_BREAKPOINT_PERCENTILE: int = 95
    # Hard upper bound on chunk word count before forced split
    CHUNK_MAX_WORDS: int = 300

    class Config:
        env_file = ".env"
        case_sensitive = True

settings = Settings()
