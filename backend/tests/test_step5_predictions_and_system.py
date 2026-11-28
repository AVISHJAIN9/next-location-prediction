import time
import pytest
from fastapi.testclient import TestClient

try:
    from backend.app.main import app
    from backend.app.core.rate_limit import rate_limiter
    from backend.app.core.cache import prediction_cache
    from backend.app.db.session import SessionLocal
    from backend.app.models.checkin import CheckIn
    from backend.app.models.feedback import Feedback
    from backend.app.models.prediction import PredictionLog
except ImportError:
    from app.main import app
    from app.core.rate_limit import rate_limiter
    from app.core.cache import prediction_cache
    from app.db.session import SessionLocal
    from app.models.checkin import CheckIn
    from app.models.feedback import Feedback
    from app.models.prediction import PredictionLog

client = TestClient(app)


def test_predict_aarav_and_cache_repeat():
    """
    Test POST /predict for Demo User #1 (Aarav):
    - First call: cache_hit=False, latency < 300ms, top-5 predictions, H3 heatmap, features.
    - Repeat call: cache_hit=True, latency < 50ms.
    """
    # Ensure cache is clear before testing
    prediction_cache.clear()

    payload = {
        "user_id": 1,
        "top_k": 5,
        "current_lat": 12.9352,
        "current_lon": 77.6245,
        "include_heatmap": True,
        "include_features": True,
    }

    # First call: uncached
    res1 = client.post("/predict", json=payload)
    assert res1.status_code == 200, res1.text
    data1 = res1.json()

    assert data1["user_id"] == 1
    assert data1["cache_hit"] is False
    assert data1["latency_ms"] < 300.0, f"Latency {data1['latency_ms']}ms exceeded 300ms budget"
    assert data1["is_cold_start"] is False
    assert len(data1["predictions"]) == 5
    assert data1["heatmap_cells"] is not None
    assert len(data1["heatmap_cells"]) > 0
    assert data1["context_features"] is not None
    assert len(data1["context_features"]) >= 30

    top_pred = data1["predictions"][0]
    assert "place_id" in top_pred
    assert "prob" in top_pred
    assert "explanations" in top_pred
    assert len(top_pred["explanations"]) > 0

    # Repeat call: cached
    res2 = client.post("/predict", json=payload)
    assert res2.status_code == 200, res2.text
    data2 = res2.json()

    assert data2["cache_hit"] is True
    assert data2["latency_ms"] < 50.0
    assert data2["predictions"][0]["place_id"] == top_pred["place_id"]


def test_predict_cold_start_fallback_user_5():
    """
    Test POST /predict for Demo User #5 (Cold Start):
    - Verifies is_cold_start=True and popularity fallback.
    """
    payload = {
        "user_id": 5,
        "top_k": 5,
        "current_lat": 12.9716,
        "current_lon": 77.5946,
    }
    res = client.post("/predict", json=payload)
    assert res.status_code == 200, res.text
    data = res.json()

    assert data["user_id"] == 5
    assert data["is_cold_start"] is True
    assert data["model_name"] == "ColdStartPopularityFallback"
    assert len(data["predictions"]) == 5
    # Verify predictions have valid places and probabilities
    for p in data["predictions"]:
        assert p["prob"] > 0
        assert p["distance_km"] >= 0


def test_cache_invalidation_on_checkin():
    """
    Verify POST /checkin invalidates user predictions in cache.
    """
    # 1. Get auth token for Demo User 2 (Priya)
    switch_res = client.post("/auth/demo-switch/2")
    assert switch_res.status_code == 200
    token = switch_res.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Enable location tracking consent
    client.put("/privacy/consent", headers=headers, json={"location_tracking_allowed": True})

    # 2. Make prediction to populate cache
    pred_res1 = client.post("/predict", json={"user_id": 2, "top_k": 3})
    assert pred_res1.status_code == 200
    assert pred_res1.json()["cache_hit"] is False

    # Second call hits cache
    pred_res2 = client.post("/predict", json={"user_id": 2, "top_k": 3})
    assert pred_res2.status_code == 200
    assert pred_res2.json()["cache_hit"] is True

    # 3. Create check-in
    checkin_res = client.post(
        "/checkin",
        headers=headers,
        json={
            "lat": 12.9716,
            "lon": 77.5946,
            "place_id": "plc_metro_mg_road",
        },
    )
    assert checkin_res.status_code == 201, checkin_res.text
    new_checkin_id = checkin_res.json()["checkin"]["id"]

    # 4. Next prediction should be cache_hit == False because user 2 was invalidated
    pred_res3 = client.post("/predict", json={"user_id": 2, "top_k": 3})
    assert pred_res3.status_code == 200
    assert pred_res3.json()["cache_hit"] is False

    # Cleanup created check-in from database
    with SessionLocal() as db:
        c = db.query(CheckIn).filter(CheckIn.id == new_checkin_id).first()
        if c:
            db.delete(c)
            db.commit()


def test_feedback_submission_and_metrics_update():
    """
    Test POST /feedback links to prediction and updates GET /metrics.
    """
    # 1. Create a prediction to obtain a valid prediction_id
    pred_res = client.post("/predict", json={"user_id": 1, "top_k": 3})
    assert pred_res.status_code == 200
    pred_id = pred_res.json()["prediction_id"]

    # 2. Submit feedback
    fb_res = client.post("/feedback", json={
        "prediction_id": pred_id,
        "is_correct": True,
        "comment": "Accurate prediction for Aarav",
    })
    assert fb_res.status_code == 201, fb_res.text
    fb_data = fb_res.json()
    assert fb_data["prediction_id"] == pred_id
    assert fb_data["is_correct"] is True
    created_fb_id = fb_data["id"]

    # 3. Verify GET /metrics reflects the feedback
    metrics_res = client.get("/metrics")
    assert metrics_res.status_code == 200
    metrics_data = metrics_res.json()
    assert metrics_data["total_predictions_logged"] > 0
    assert metrics_data["total_feedback_received"] > 0
    assert len(metrics_data["models"]) >= 2
    assert len(metrics_data["ab_summary"]) >= 1

    # Cleanup created feedback and prediction log
    with SessionLocal() as db:
        fb = db.query(Feedback).filter(Feedback.id == created_fb_id).first()
        if fb:
            db.delete(fb)
        pl = db.query(PredictionLog).filter(PredictionLog.id == pred_id).first()
        if pl:
            db.delete(pl)
        db.commit()


def test_batch_prediction_job_lifecycle():
    """
    Test POST /predict/batch launches background job and GET /predict/batch/{id} completes.
    """
    req_payload = {
        "user_ids": [1, 2, 3],
        "top_k": 3,
    }
    launch_res = client.post("/predict/batch", json=req_payload)
    assert launch_res.status_code == 202, launch_res.text
    job_info = launch_res.json()
    job_id = job_info["job_id"]
    assert job_info["total_users"] == 3

    # Poll status until completed (background task runs immediately in TestClient)
    for _ in range(10):
        status_res = client.get(f"/predict/batch/{job_id}")
        assert status_res.status_code == 200
        st = status_res.json()
        if st["status"] == "completed":
            break
        time.sleep(0.05)

    assert st["status"] == "completed"
    assert st["completed_users"] == 3
    assert st["results"] is not None
    assert "1" in st["results"]
    assert len(st["results"]["1"]["predictions"]) == 3


def test_admin_model_switching():
    """
    Test GET /admin/models, POST /admin/model-version hot-swap, and cache flush.
    """
    # 1. Check current models
    list_res = client.get("/admin/models")
    assert list_res.status_code == 200
    models_info = list_res.json()
    orig_version = models_info["active_model_version"]
    assert orig_version in ("v2.0", "v3.0")

    # 2. Switch to v1.0
    switch_res = client.post("/admin/model-version", json={
        "model_version": "v1.0",
        "ab_testing_enabled": False,
    })
    assert switch_res.status_code == 200
    assert switch_res.json()["active_version"] == "v1.0"

    # Verify metrics shows v1.0
    m_res = client.get("/metrics")
    assert m_res.json()["active_model_version"] == "v1.0"

    # 3. Switch back to original active version
    switch_back = client.post("/admin/model-version", json={
        "model_version": orig_version,
        "ab_testing_enabled": True,
    })
    assert switch_back.status_code == 200
    assert switch_back.json()["active_version"] == orig_version


def test_admin_retrain_trigger_and_status():
    """
    Test POST /admin/retrain-trigger runs pipeline rebuild and GET /admin/retrain-status reports completion.
    """
    trigger_res = client.post("/admin/retrain-trigger")
    assert trigger_res.status_code == 200, trigger_res.text
    t_data = trigger_res.json()
    assert t_data["status"] == "completed"
    assert t_data["session_stats"] is not None
    assert t_data["feature_counts"] is not None

    status_res = client.get("/admin/retrain-status")
    assert status_res.status_code == 200
    s_data = status_res.json()
    assert s_data["status"] == "completed"


def test_system_telemetry_metrics():
    """
    Test GET /system/telemetry returns latency percentiles, SLA budget compliance, and cache metrics.
    """
    res = client.get("/system/telemetry")
    assert res.status_code == 200, res.text
    data = res.json()

    assert data["total_requests"] >= 1
    assert data["error_rate_pct"] >= 0.0
    assert data["p50_latency_ms"] >= 0.0
    assert data["p95_latency_ms"] >= 0.0
    assert data["p99_latency_ms"] >= 0.0
    assert data["prediction_p50_ms"] >= 0.0
    assert data["budget_compliance_pct"] >= 90.0
    assert data["uptime_seconds"] >= 0.0

    cache_s = data["cache_stats"]
    assert "size" in cache_s
    assert "maxsize" in cache_s
    assert "hit_rate" in cache_s


def test_rate_limiter_triggers_429():
    """
    Test rate limiter blocks requests exceeding configured rate limit and sets Retry-After header.
    """
    rate_limiter.reset()
    rate_limiter.set_limit(2)

    try:
        # Request 1: OK
        r1 = client.get("/places/categories")
        assert r1.status_code == 200
        assert "X-RateLimit-Limit" in r1.headers

        # Request 2: OK
        r2 = client.get("/places/categories")
        assert r2.status_code == 200

        # Request 3: Blocked with 429
        r3 = client.get("/places/categories")
        assert r3.status_code == 429
        assert "Retry-After" in r3.headers
        assert "Rate limit exceeded" in r3.json()["detail"]
    finally:
        # Cleanly restore defaults
        rate_limiter.reset()
        rate_limiter.reset_limit()


def test_websocket_location_stream():
    """
    Test /ws/location/{user_id} live location stream:
    - Verifies initial connected greeting.
    - Verifies ping -> pong heartbeat.
    - Verifies location_update returns nearest venue and top-3 live predictions.
    """
    with client.websocket_connect("/ws/location/1") as ws:
        # 1. Initial greeting
        greeting = ws.receive_json()
        assert greeting["type"] == "connected"
        assert greeting["user_id"] == 1

        # 2. Ping-pong
        ws.send_json({"type": "ping"})
        pong = ws.receive_json()
        assert pong["type"] == "pong"
        assert "timestamp" in pong

        # 3. Location update
        ws.send_json({"type": "location_update", "lat": 12.9352, "lon": 77.6245})
        update_resp = ws.receive_json()
        assert update_resp["type"] == "live_position"
        assert update_resp["user_id"] == 1
        assert "nearest_place" in update_resp
        assert update_resp["nearest_place"]["place_id"] != "unknown"
        assert len(update_resp["live_predictions"]) == 3
