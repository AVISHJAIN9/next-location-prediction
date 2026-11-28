import concurrent.futures
import logging
import os
import threading
from typing import Optional, Set, Tuple
import cachetools
import httpx

try:
    from backend.app.core.config import settings
except ImportError:
    from app.core.config import settings

logger = logging.getLogger(__name__)

# In-memory TTL cache: 256 cells cached for 30 minutes (1800s)
_weather_cache: cachetools.TTLCache = cachetools.TTLCache(maxsize=256, ttl=1800)
_fetching_keys: Set[Tuple[float, float]] = set()
_lock = threading.Lock()

# Bounded thread pool for asynchronous background weather warming
_weather_executor = concurrent.futures.ThreadPoolExecutor(
    max_workers=2, thread_name_prefix="weather_warmer"
)


def _fetch_weather_async(
    cache_key: Tuple[float, float],
    lat: float,
    lon: float,
    fallback_temp: float,
    fallback_raining: bool,
) -> None:
    """Background worker to fetch Open-Meteo weather without blocking /predict."""
    url = (
        f"https://api.open-meteo.com/v1/forecast"
        f"?latitude={lat:.4f}&longitude={lon:.4f}&current=temperature_2m,precipitation"
    )
    try:
        with httpx.Client(timeout=1.5) as client:
            resp = client.get(url)
            if resp.status_code == 200:
                data = resp.json()
                current = data.get("current", {})
                temp = float(current.get("temperature_2m", fallback_temp))
                precip = float(current.get("precipitation", 0.0))
                is_raining = precip > 0.1
                with _lock:
                    _weather_cache[cache_key] = (temp, is_raining, "live")
    except Exception as exc:
        logger.debug(f"Background Open-Meteo weather fetch error: {exc}")
    finally:
        with _lock:
            _fetching_keys.discard(cache_key)


def get_current_weather(
    lat: float,
    lon: float,
    fallback_temp: float = 26.0,
    fallback_raining: bool = False,
    timeout_seconds: float = 1.0,
) -> Tuple[float, bool, str]:
    """
    Fetches real-time ambient weather for coordinates.
    CRITICAL SLA REQUIREMENT: NEVER blocks the /predict request path on slow network calls.
    - If cached, returns immediately (< 0.05ms) with source="cached".
    - If not cached, returns fallback values immediately with source="offline_default"
      and submits a background fetch to bounded thread pool.
    """
    # Deterministic test bypass
    if "PYTEST_CURRENT_TEST" in os.environ or not getattr(settings, "ENABLE_LIVE_WEATHER", True):
        return (fallback_temp, fallback_raining, "offline_default")

    # Round coordinates to ~1.1km grid cell for caching
    cache_key = (round(lat, 2), round(lon, 2))
    with _lock:
        if cache_key in _weather_cache:
            entry = _weather_cache[cache_key]
            if len(entry) == 3:
                return (entry[0], entry[1], "cached")
            return (entry[0], entry[1], "cached")

        # Trigger background fetch once per cache key without blocking the event loop
        if cache_key not in _fetching_keys:
            _fetching_keys.add(cache_key)
            try:
                _weather_executor.submit(
                    _fetch_weather_async,
                    cache_key,
                    lat,
                    lon,
                    fallback_temp,
                    fallback_raining,
                )
            except Exception as e:
                logger.debug(f"Could not submit weather warm task: {e}")
                _fetching_keys.discard(cache_key)

    # Graceful immediate return of fallback data (never waits on internet)
    return (fallback_temp, fallback_raining, "offline_default")


def clear_weather_cache() -> None:
    """Clears the in-memory weather cache."""
    with _lock:
        _weather_cache.clear()
        _fetching_keys.clear()


def clear_weather_cache() -> None:
    """Clears the in-memory weather cache."""
    with _lock:
        _weather_cache.clear()
        _fetching_keys.clear()
