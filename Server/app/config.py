from pydantic_settings import BaseSettings
from typing import List

class Settings(BaseSettings):
    
    # App Info
    APP_NAME: str = "Study Aid API"
    DEBUG: bool = False
    API_V1_PREFIX: str = "/api/v1"

    # Security
    SECRET_KEY: str
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    
    # Database
    DATABASE_URL: str
    
    # CORS
    ALLOWED_ORIGINS: List[str] = [
        "http://localhost:3000",  
        "http://localhost:5173",  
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
    
    # SendGrid
    SENDGRID_API_KEY: str = ""
    EMAIL_FROM: str = "noreply@studyaid.app"
    EMAIL_FROM_NAME: str = "StudyAid"

    # Frontend base URL (used in reset email links)
    FRONTEND_URL: str = "http://localhost:5173"

    # Password reset token TTL
    RESET_TOKEN_EXPIRE_MINUTES: int = 30

    # Upload limits (total document count per user)
    FREE_TIER_UPLOAD_LIMIT: int = 5
    PREMIUM_TIER_UPLOAD_LIMIT: int = 50

    # Upload rate limits (requests per hour, sliding window)
    FREE_TIER_UPLOAD_RATE_REQUESTS: int = 3
    PREMIUM_TIER_UPLOAD_RATE_REQUESTS: int = 10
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
    R2_BUCKET_NAME: str = "studyaid-uploads"
    # Presigned URL TTL in seconds (1 hour)
    R2_PRESIGNED_URL_EXPIRES: int = 3600

    # ClamAV
    CLAMAV_HOST: str = "localhost"
    CLAMAV_PORT: int = 3310

    # Anthropic
    ANTHROPIC_API_KEY: str = ""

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