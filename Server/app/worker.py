import logging

from arq.connections import RedisSettings
from app.tasks.email import send_password_reset_email
from app.tasks.processing import process_document
from app.config import settings

logger = logging.getLogger(__name__)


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


async def startup(ctx: dict) -> None:
    """Pre-warm the embedding model and recover any orphaned processing documents."""
    from app.processing.embedder import _get_model
    from arq import create_pool
    from app.db.session import SessionLocal
    from app.models.document import Document, DocumentStatus

    logger.info("Pre-warming embedding model...")
    _get_model()
    logger.info("Embedding model ready")

    # Re-enqueue documents left in 'processing' or 'pending' from a previous
    # worker that was killed mid-run or during a deployment restart.
    try:
        db = SessionLocal()
        orphaned = (
            db.query(Document)
            .filter(Document.status.in_([DocumentStatus.processing, DocumentStatus.pending]))
            .all()
        )
        db.close()

        if orphaned:
            pool = await create_pool(parse_redis_settings(settings.REDIS_URL))
            for doc in orphaned:
                await pool.enqueue_job("process_document", doc.id)
                logger.info("Re-enqueued orphaned document_id=%s (%s)", doc.id, doc.original_filename)
            await pool.close()
            logger.info("Re-enqueued %d orphaned document(s)", len(orphaned))
    except Exception as exc:
        logger.error("Failed to re-enqueue orphaned documents: %s", exc)


class WorkerSettings:
    """
    ARQ worker configuration.

    Run the worker with:
        python -m arq app.worker.WorkerSettings
    """
    functions = [send_password_reset_email, process_document]
    redis_settings = parse_redis_settings(settings.REDIS_URL)
    on_startup = startup

    max_tries = 3
    job_timeout = 900  # 15 minutes — large docs need time for CPU embedding + LLM calls
