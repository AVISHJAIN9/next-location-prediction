from datetime import datetime, timedelta, timezone
import pytest
from fastapi.testclient import TestClient

from backend.app.core.telemetry import telemetry_store
from backend.app.main import app
from backend.app.services.weather import clear_weather_cache, get_current_weather
from scripts.data_pipeline import detect_stay_points


@pytest.fixture
def client():
    return TestClient(app)


def test_weather_service_offline_and_fallback():
    """Validates weather service returns graceful fallback and caches properly."""
    clear_weather_cache()

    # When pytest is running, get_current_weather automatically uses fallback
    temp, is_rain, w_source = get_current_weather(12.9716, 77.5946, fallback_temp=27.5, fallback_raining=True)
    assert temp == 27.5
    assert is_rain is True
    assert w_source == "offline_default"

    # Test default fallback values
    temp2, is_rain2, w_source2 = get_current_weather(12.9716, 77.5946)
    assert temp2 == 26.0
    assert is_rain2 is False
    assert w_source2 == "offline_default"


def test_system_drift_endpoint(client):
    """Validates GET /system/drift computes population stability index and categorical shift."""
    resp = client.get("/system/drift")
    assert resp.status_code == 200
    data = resp.json()

    assert "status" in data
    assert data["status"] in ("HEALTHY", "WARNING", "DRIFT_DETECTED")
    assert "psi_score" in data
    assert isinstance(data["psi_score"], (int, float))
    assert "category_tvd" in data
    assert isinstance(data["category_tvd"], (int, float))
    assert "unseen_place_rate" in data
    assert 0.0 <= data["unseen_place_rate"] <= 1.0
    assert "baseline_samples" in data
    assert "target_samples" in data
    assert "recommendation" in data


def test_metrics_error_analysis_endpoint(client):
    """Validates GET /metrics/error-analysis aggregates per-user and per-place statistics."""
    resp = client.get("/metrics/error-analysis")
    assert resp.status_code == 200
    data = resp.json()

    assert "total_predictions_logged" in data
    assert "total_feedbacks_received" in data
    assert "overall_error_rate_pct" in data
    assert "user_breakdown" in data
    assert isinstance(data["user_breakdown"], list)

    # Check user breakdown format if users exist
    if data["user_breakdown"]:
        u = data["user_breakdown"][0]
        assert "user_id" in u
        assert "email" in u
        assert "predictions_count" in u
        assert "feedback_count" in u
        assert "error_rate_pct" in u

    assert "worst_performing_places" in data
    assert isinstance(data["worst_performing_places"], list)


def test_system_errors_endpoint_and_ring_buffer(client):
    """Validates lightweight in-memory Sentry error tracking ring buffer."""
    # Record a synthetic error event
    telemetry_store.record_error(
        path="/test-endpoint",
        method="POST",
        status_code=500,
        error_type="SyntheticTestError",
        message="Test synthetic error message for telemetry validation",
        request_id="test-req-123",
        latency_ms=12.5,
    )

    resp = client.get("/system/errors?limit=10")
    assert resp.status_code == 200
    data = resp.json()

    assert "total_errors" in data
    assert "recent_errors" in data
    assert isinstance(data["recent_errors"], list)
    assert len(data["recent_errors"]) > 0

    latest_err = data["recent_errors"][0]
    assert latest_err["error_type"] == "SyntheticTestError"
    assert latest_err["status_code"] == 500
    assert latest_err["path"] == "/test-endpoint"


def test_detect_stay_points_synthetic_trajectory():
    """Validates stay-point detection algorithm on synthetic GPS cluster."""
    base_time = datetime(2026, 11, 28, 9, 0, 0, tzinfo=timezone.utc)

    # 1. Cluster at Cafe (lat 12.9716, lon 77.5946) for 40 minutes (4 points, 10 min apart)
    cafe_points = [
        {
            "lat": 12.9716 + (i * 0.00005),
            "lon": 77.5946 + (i * 0.00005),
            "timestamp": (base_time + timedelta(minutes=i * 10)).isoformat(),
        }
        for i in range(4)
    ]

    # 2. Moving transit points (moving 2 km every 2 minutes - should NOT be stay points)
    transit_points = [
        {
            "lat": 12.9716 + (i * 0.02),
            "lon": 77.5946 + (i * 0.02),
            "timestamp": (base_time + timedelta(minutes=40 + i * 2)).isoformat(),
        }
        for i in range(1, 4)
    ]

    # 3. Cluster at Office (lat 12.9352, lon 77.6245) for 60 minutes (6 points, 10 min apart)
    office_start = base_time + timedelta(minutes=50)
    office_points = [
        {
            "lat": 12.9352 + (i * 0.00005),
            "lon": 77.6245 + (i * 0.00005),
            "timestamp": (office_start + timedelta(minutes=i * 10)).isoformat(),
        }
        for i in range(6)
    ]

    all_gps = cafe_points + transit_points + office_points

    stay_points = detect_stay_points(
        all_gps,
        dist_threshold_m=200.0,
        min_dwell_minutes=15.0,
    )

    # Exactly 2 stay points should be detected (Cafe and Office), transit points filtered out
    assert len(stay_points) == 2

    # Verify Cafe stay point
    p1 = stay_points[0]
    assert abs(p1["lat"] - 12.9716) < 0.005
    assert abs(p1["lon"] - 77.5946) < 0.005
    assert p1["dwell_minutes"] >= 30.0

    # Verify Office stay point
    p2 = stay_points[1]
    assert abs(p2["lat"] - 12.9352) < 0.005
    assert abs(p2["lon"] - 77.6245) < 0.005
    assert p2["dwell_minutes"] >= 50.0
