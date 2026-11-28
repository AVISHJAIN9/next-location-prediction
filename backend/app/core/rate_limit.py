import math
import threading
import time
from collections import defaultdict
from typing import Dict, List, Optional, Tuple
from fastapi import HTTPException, Request, Response, status

try:
    from backend.app.core.config import settings
except ImportError:
    from app.core.config import settings


class RateLimiter:
    """
    Thread-safe sliding-window in-memory rate limiter.
    Tracks timestamp windows per client IP or authenticated user ID.
    """

    def __init__(self, requests_per_minute: Optional[int] = None):
        self._default_limit = requests_per_minute or settings.RATE_LIMIT_PER_MIN
        self._current_limit = self._default_limit
        self._window_seconds: float = 60.0
        self._requests: Dict[str, List[float]] = defaultdict(list)
        self._lock = threading.RLock()
        self._enabled: bool = True

    def set_limit(self, limit: int) -> None:
        """Sets a temporary or permanent rate limit override (useful in tests)."""
        with self._lock:
            self._current_limit = max(1, limit)

    def reset_limit(self) -> None:
        """Restores default rate limit."""
        with self._lock:
            self._current_limit = self._default_limit

    def set_enabled(self, enabled: bool) -> None:
        """Enables or disables rate limiting globally."""
        with self._lock:
            self._enabled = enabled

    def reset(self) -> None:
        """Clears all tracking history."""
        with self._lock:
            self._requests.clear()
            self._current_limit = self._default_limit

    def check(self, key: str) -> Tuple[bool, int, int]:
        """
        Evaluates sliding window for given key.
        Returns: (is_allowed, remaining_quota, retry_after_seconds)
        """
        if not self._enabled:
            return True, self._current_limit, 0

        now = time.time()
        window_start = now - self._window_seconds

        with self._lock:
            # Prune timestamps outside current 60s sliding window
            timestamps = self._requests[key]
            valid_timestamps = [t for t in timestamps if t > window_start]

            if len(valid_timestamps) >= self._current_limit:
                oldest_ts = valid_timestamps[0]
                retry_after = max(1, int(math.ceil(self._window_seconds - (now - oldest_ts))))
                self._requests[key] = valid_timestamps
                return False, 0, retry_after

            valid_timestamps.append(now)
            self._requests[key] = valid_timestamps
            remaining = self._current_limit - len(valid_timestamps)
            return True, remaining, 0


# Global singleton instance
rate_limiter = RateLimiter()


def get_client_identifier(request: Request) -> str:
    """Extracts client IP or authorization subject for rate limit grouping."""
    auth_header = request.headers.get("Authorization")
    if auth_header and auth_header.startswith("Bearer "):
        # Group by token signature tail to avoid decoding JWT overhead in middleware
        return f"auth_{auth_header[-16:]}"

    client_host = request.client.host if request.client else "127.0.0.1"
    forwarded = request.headers.get("X-Forwarded-For")
    if forwarded:
        client_host = forwarded.split(",")[0].strip()
    return f"ip_{client_host}"
