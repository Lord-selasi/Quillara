from arq.connections import RedisSettings
from app.tasks.email import send_password_reset_email
from app.tasks.processing import process_document
from app.config import settings


def parse_redis_settings(url: str) -> RedisSettings:
    """Convert a redis:// URL string into an arq RedisSettings object."""
    from urllib.parse import urlparse
    parsed = urlparse(url)
    db = int(parsed.path.lstrip("/") or 0)
    return RedisSettings(
        host=parsed.hostname or "localhost",
        port=parsed.port or 6379,
        database=db,
        password=parsed.password,
    )


class WorkerSettings:
    """
    ARQ worker configuration.

    Run the worker with:
        python -m arq app.worker.WorkerSettings
    """
    functions = [send_password_reset_email, process_document]
    redis_settings = parse_redis_settings(settings.REDIS_URL)

    # Retry failed jobs up to 3 times
    max_tries = 3
    # process_document involves ML inference + LLM API call; allow up to 5 minutes
    job_timeout = 300
