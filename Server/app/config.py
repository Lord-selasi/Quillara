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

    # Upload limits
    FREE_TIER_UPLOAD_LIMIT: int = 5
    PREMIUM_TIER_UPLOAD_LIMIT: int = 50
    
    class Config:
        env_file = ".env"
        case_sensitive = True

settings = Settings()