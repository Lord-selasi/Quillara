import json
import time
import logging
from uuid import uuid4

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from slowapi.util import get_remote_address

from app.core.metrics import metrics_collector

logger = logging.getLogger("studyaid.access")


class LoggingMetricsMiddleware(BaseHTTPMiddleware):
    """
    Middleware that:
      1. Emits a structured JSON log line for every request.
      2. Feeds request data into MetricsCollector for the monitoring dashboard.

    Each request gets a short random request_id for log correlation.
    """

    async def dispatch(self, request: Request, call_next):
        start = time.time()
        request_id = uuid4().hex[:8]

        response = await call_next(request)

        duration_ms = (time.time() - start) * 1000

        log_record = {
            "request_id": request_id,
            "method": request.method,
            "path": request.url.path,
            "status_code": response.status_code,
            "duration_ms": round(duration_ms, 2),
            "ip": get_remote_address(request),
        }

        if response.status_code >= 500:
            logger.error(json.dumps(log_record))
        elif response.status_code >= 400:
            logger.warning(json.dumps(log_record))
        else:
            logger.info(json.dumps(log_record))

        await metrics_collector.record(
            method=request.method,
            path=request.url.path,
            status_code=response.status_code,
            duration_ms=duration_ms,
        )

        return response
