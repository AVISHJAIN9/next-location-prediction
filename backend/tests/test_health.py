import pytest
from fastapi.testclient import TestClient

try:
    from backend.app.main import app
except ImportError:
    from app.main import app

client = TestClient(app)


def test_health_check_returns_200():
    """Verify GET /health returns HTTP 200 with valid JSON schema and telemetry headers."""
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"
    assert "version" in data
    assert "uptime_seconds" in data
    assert data["db_status"] == "connected"
    assert "database_records" in data
    assert "X-Request-ID" in response.headers
    assert "X-Process-Time-Ms" in response.headers


def test_api_v1_health_returns_200():
    """Verify GET /api/health also returns HTTP 200."""
    response = client.get("/api/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"


def test_openapi_schema_loads_cleanly():
    """Verify GET /openapi.json loads valid schema with documentation."""
    response = client.get("/openapi.json")
    assert response.status_code == 200
    schema = response.json()
    assert "openapi" in schema
    assert "paths" in schema
    assert "/health" in schema["paths"]


def test_root_endpoint():
    """Verify root / returns 200 with documentation links."""
    response = client.get("/")
    assert response.status_code == 200
    data = response.json()
    assert data["docs"] == "/docs"
    assert data["health"] == "/health"
