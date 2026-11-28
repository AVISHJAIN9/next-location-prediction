"""
Test Suite for Step 12 Real-World Robustness and Audited Risks:
1. HMAC-SHA256 password verify cache & cache invalidation
2. Auth-tier rate limiting (20/min brute-force limit vs 600/min general)
3. Weather service background warming with thread pool & weather_source field
4. Invalidation of drift and error analytics caches on check-in
5. SQLite busy exception handling (HTTP 503 error envelope)
"""

import sqlite3
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import OperationalError as SQLAlchemyOperationalError

from backend.app.core.security import (
    _compute_auth_cache_key,
    _verified_auth_cache,
    hash_password,
    invalidate_password_cache,
    verify_password,
)
from backend.app.services.weather import clear_weather_cache, get_current_weather
from backend.app.main import app, auth_rate_limiter, rate_limiter
from backend.app.api.routes.predictions import _drift_cache, _error_analysis_cache


@pytest.fixture
def client():
    return TestClient(app)


def test_hmac_password_verify_cache():
    """Validates password verification caches HMAC digest instead of plaintext keys."""
    invalidate_password_cache()
    plain = "secure_user_pw_123"
    hashed = hash_password(plain)

    # Initial check
    key = _compute_auth_cache_key(plain, hashed)
    assert key not in _verified_auth_cache

    assert verify_password(plain, hashed) is True
    assert key in _verified_auth_cache
    assert _verified_auth_cache[key] is True

    # Cache hit check
    assert verify_password(plain, hashed) is True

    # Invalidation check
    invalidate_password_cache()
    assert key not in _verified_auth_cache


def test_weather_source_metadata():
    """Validates weather service returns source indicator."""
    clear_weather_cache()
    temp, is_rain, source = get_current_weather(12.9716, 77.5946, fallback_temp=25.0)
    assert temp == 25.0
    assert is_rain is False
    assert source == "offline_default"


def test_auth_route_strict_rate_limiting(client: TestClient):
    """Validates /auth/login and /auth/register are throttled by auth_rate_limiter."""
    auth_rate_limiter.reset()
    auth_rate_limiter.set_limit(3)  # temporarily set to 3 for testing

    try:
        for i in range(3):
            resp = client.post("/auth/login", json={"email": "wrong@demo.local", "password": "wrong"})
            assert resp.status_code in (401, 200)

        # 4th request must be throttled with HTTP 429
        resp = client.post("/auth/login", json={"email": "wrong@demo.local", "password": "wrong"})
        assert resp.status_code == 429
        data = resp.json()
        assert "Authentication rate limit exceeded" in data["detail"]
        assert "Retry-After" in resp.headers
    finally:
        auth_rate_limiter.reset_limit()
        auth_rate_limiter.reset()


def test_checkin_invalidates_observability_caches(client: TestClient):
    """Validates that a new check-in resets drift and error analytics caches."""
    _drift_cache["expires_at"] = 9999999999.0
    _error_analysis_cache["expires_at"] = 9999999999.0

    resp = client.post(
        "/checkin",
        json={
            "user_id": 1,
            "place_id": "plc_metro_indiranagar",
        },
    )
    assert resp.status_code == 201

    # Observability caches should be marked expired (expires_at == 0.0)
    assert _drift_cache["expires_at"] == 0.0
    assert _error_analysis_cache["expires_at"] == 0.0


def test_sqlite_busy_exception_handler(client: TestClient):
    """Validates global SQLite OperationalError handler returns clean HTTP 503."""
    @app.get("/test-db-busy")
    def trigger_db_busy():
        raise sqlite3.OperationalError("database is locked")

    resp = client.get("/test-db-busy")
    assert resp.status_code == 503
    data = resp.json()
    assert data["code"] == "DB_BUSY"
    assert "temporarily busy" in data["detail"]
    assert resp.headers.get("Retry-After") == "1"
