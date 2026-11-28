import threading
from typing import Any, Dict, Optional
import cachetools

try:
    from backend.app.core.config import settings
except ImportError:
    from app.core.config import settings


class PredictionCache:
    """
    Thread-safe in-memory cache for next-location prediction responses
    backed by cachetools.TTLCache.
    """

    def __init__(self, maxsize: int = 1024, ttl: Optional[int] = None):
        self.maxsize = maxsize
        self.ttl = ttl if ttl is not None else settings.CACHE_TTL_SECONDS
        self._cache: cachetools.TTLCache = cachetools.TTLCache(
            maxsize=self.maxsize, ttl=self.ttl
        )
        self._lock = threading.RLock()
        self.hits: int = 0
        self.misses: int = 0

    def get(self, key: str) -> Optional[Any]:
        """Fetches an item by key. Updates hit/miss counters."""
        with self._lock:
            if key in self._cache:
                self.hits += 1
                return self._cache[key]
            self.misses += 1
            return None

    def set(self, key: str, value: Any) -> None:
        """Stores an item in the TTL cache."""
        with self._lock:
            self._cache[key] = value

    def invalidate_user(self, user_id: int) -> int:
        """
        Invalidates all cached prediction payloads associated with a specific user.
        Returns the number of invalidated cache entries.
        """
        prefix = f"user_{user_id}:"
        with self._lock:
            keys_to_delete = [k for k in self._cache if k.startswith(prefix) or f":u{user_id}:" in k]
            for k in keys_to_delete:
                try:
                    del self._cache[k]
                except KeyError:
                    pass
            return len(keys_to_delete)

    def clear(self) -> None:
        """Empties the cache completely."""
        with self._lock:
            self._cache.clear()

    def stats(self) -> Dict[str, Any]:
        """Returns cache telemetry including hit rate and size."""
        with self._lock:
            total = self.hits + self.misses
            hit_rate = round(self.hits / total, 4) if total > 0 else 0.0
            return {
                "size": len(self._cache),
                "maxsize": self.maxsize,
                "ttl_seconds": self.ttl,
                "hits": self.hits,
                "misses": self.misses,
                "hit_rate": hit_rate,
            }


# Global singleton instance
prediction_cache = PredictionCache()
