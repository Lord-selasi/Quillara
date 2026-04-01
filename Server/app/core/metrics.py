import asyncio
import time
from collections import defaultdict, deque
from dataclasses import dataclass, field


@dataclass
class EndpointMetrics:
    request_count: int = 0
    error_count: int = 0
    total_duration_ms: float = 0.0

    @property
    def avg_response_time_ms(self) -> float:
        if self.request_count == 0:
            return 0.0
        return round(self.total_duration_ms / self.request_count, 2)


class MetricsCollector:
    """
    In-memory metrics collector. Thread-safe via asyncio.Lock.

    Tracks per-endpoint request counts, error counts, response times,
    status code distribution, recent errors, and rate limit hits.

    Resets on process restart — not persistent across deployments.
    """

    def __init__(self) -> None:
        self._lock = asyncio.Lock()
        self.start_time: float = time.time()
        self.total_requests: int = 0
        self.status_codes: dict[int, int] = defaultdict(int)
        self.endpoints: dict[str, EndpointMetrics] = defaultdict(EndpointMetrics)
        self.recent_errors: deque = deque(maxlen=50)
        self.rate_limit_hits: int = 0

    async def record(
        self, method: str, path: str, status_code: int, duration_ms: float
    ) -> None:
        async with self._lock:
            self.total_requests += 1
            self.status_codes[status_code] += 1

            key = f"{method} {path}"
            m = self.endpoints[key]
            m.request_count += 1
            m.total_duration_ms += duration_ms

            if status_code >= 400:
                m.error_count += 1
                self.recent_errors.append({
                    "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                    "method": method,
                    "path": path,
                    "status_code": status_code,
                })

    async def increment_rate_limit_hits(self) -> None:
        async with self._lock:
            self.rate_limit_hits += 1

    def snapshot(self) -> dict:
        """Returns a point-in-time copy of all metrics. No lock — slight inconsistency is acceptable for monitoring."""
        uptime = time.time() - self.start_time
        total = self.total_requests
        errors = sum(
            count for code, count in self.status_codes.items() if code >= 400
        )
        return {
            "uptime_seconds": round(uptime, 1),
            "total_requests": total,
            "error_rate": round((errors / total * 100), 2) if total > 0 else 0.0,
            "status_codes": dict(self.status_codes),
            "endpoints": [
                {
                    "endpoint": k,
                    "request_count": v.request_count,
                    "error_count": v.error_count,
                    "avg_response_time_ms": v.avg_response_time_ms,
                }
                for k, v in sorted(
                    self.endpoints.items(),
                    key=lambda x: x[1].request_count,
                    reverse=True,
                )
            ],
            "recent_errors": list(self.recent_errors),
            "rate_limit_hits": self.rate_limit_hits,
        }


# Module-level singleton imported by middleware and admin router
metrics_collector = MetricsCollector()
