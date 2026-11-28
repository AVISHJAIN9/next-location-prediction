import time
from datetime import datetime, timedelta, timezone
import pytest
from fastapi.testclient import TestClient

try:
    from backend.app.main import app
    from backend.app.core.cache import prediction_cache
    from backend.app.db.session import SessionLocal
    from backend.app.models.checkin import CheckIn
    from backend.app.models.feedback import Feedback
    from backend.app.models.prediction import PredictionLog
    from backend.app.models.user import User
except ImportError:
    from app.main import app
    from app.core.cache import prediction_cache
    from app.db.session import SessionLocal
    from app.models.checkin import CheckIn
    from app.models.feedback import Feedback
    from app.models.prediction import PredictionLog
    from app.models.user import User

client = TestClient(app)


def test_complete_user_lifecycle_journey():
    """
    Step 10 End-to-End Integration Journey:
    1. Register new user -> JWT + default consent=False.
    2. Call POST /predict -> is_cold_start=True under <300ms.
    3. Checkin blocked by HTTP 403 privacy gate.
    4. Enable consent via PUT /privacy/consent.
    5. Record 3 sequential visits -> H3 res-8 tagging & session segmentation.
    6. Query history with filters & download anonymized CSV export.
    7. Call POST /predict -> is_cold_start=False, cache_hit=False -> cache_hit=True.
    8. Submit feedback -> verify GET /metrics reflection.
    9. Launch & poll batch prediction job.
    10. Execute Right-to-be-Forgotten -> clean database state.
    """
    test_email = "e2e_journey_tester@demo.local"
    test_password = "SecurePassword123!"

    # Ensure clean starting state for this email
    with SessionLocal() as db:
        existing = db.query(User).filter(User.email == test_email).first()
        if existing:
            db.delete(existing)
            db.commit()

    prediction_cache.clear()

    # -------------------------------------------------------------
    # Step 1: Register New User
    # -------------------------------------------------------------
    reg_res = client.post("/auth/register", json={
        "name": "E2E Journey Tester",
        "email": test_email,
        "password": test_password,
    })
    assert reg_res.status_code == 201, reg_res.text
    reg_data = reg_res.json()
    assert "access_token" in reg_data
    token = reg_data["access_token"]
    user_id = reg_data["user"]["id"]
    headers = {"Authorization": f"Bearer {token}"}

    assert reg_data["user"]["consent"]["location_tracking_allowed"] is False
    assert reg_data["user"]["consent"]["analytics_allowed"] is False

    # -------------------------------------------------------------
    # Step 2: Cold-Start Prediction (<300ms SLA)
    # -------------------------------------------------------------
    cold_pred_res = client.post("/predict", json={
        "user_id": user_id,
        "top_k": 5,
        "current_lat": 12.9716,
        "current_lon": 77.5946,
    })
    assert cold_pred_res.status_code == 200, cold_pred_res.text
    cold_data = cold_pred_res.json()
    assert cold_data["is_cold_start"] is True
    assert cold_data["model_name"] == "ColdStartPopularityFallback"
    assert cold_data["latency_ms"] < 300.0
    assert len(cold_data["predictions"]) == 5

    # -------------------------------------------------------------
    # Step 3: Consent Gate Block (HTTP 403)
    # -------------------------------------------------------------
    blocked_chk = client.post("/checkin", headers=headers, json={
        "place_id": "plc_metro_mg_road",
        "lat": 12.9756,
        "lon": 77.6066,
    })
    assert blocked_chk.status_code == 403
    assert "consent" in blocked_chk.json()["detail"].lower()

    # -------------------------------------------------------------
    # Step 4: Grant Privacy Consent
    # -------------------------------------------------------------
    consent_res = client.put("/privacy/consent", headers=headers, json={
        "location_tracking_allowed": True,
        "analytics_allowed": True,
    })
    assert consent_res.status_code == 200, consent_res.text
    assert consent_res.json()["location_tracking_allowed"] is True

    # -------------------------------------------------------------
    # Step 5: Record 3 Sequential Check-ins
    # -------------------------------------------------------------
    now = datetime.now(timezone.utc)
    checkins_data = [
        {"place_id": "plc_metro_mg_road", "lat": 12.9756, "lon": 77.6066, "timestamp": (now - timedelta(hours=2)).isoformat()},
        {"place_id": "plc_cafe_starbucks_church", "lat": 12.9748, "lon": 77.6042, "timestamp": (now - timedelta(hours=1)).isoformat()},
        {"place_id": "plc_cowork_wework_galaxy", "lat": 12.9712, "lon": 77.6098, "timestamp": (now - timedelta(minutes=15)).isoformat()},
    ]

    for chk in checkins_data:
        res = client.post("/checkin", headers=headers, json=chk)
        assert res.status_code == 201, res.text
        item = res.json()["checkin"]
        assert item["place_id"] == chk["place_id"]
        assert item["h3_cell"].startswith("88")
        assert item["session_id"] is not None

    # -------------------------------------------------------------
    # Step 6: Query History & Download Anonymized CSV Export
    # -------------------------------------------------------------
    hist_res = client.get(f"/history/{user_id}?limit=10")
    assert hist_res.status_code == 200
    hist_data = hist_res.json()
    assert hist_data["total"] == 3
    assert len(hist_data["checkins"]) == 3

    export_res = client.get(f"/history/{user_id}/export?anonymize=true")
    assert export_res.status_code == 200
    assert "text/csv" in export_res.headers["content-type"]
    csv_text = export_res.text
    assert "user_id,checkin_id" in csv_text
    # Verify raw integer user_id is not exposed in anonymized CSV
    lines = csv_text.strip().split("\n")
    assert len(lines) == 4  # header + 3 checkins
    assert not lines[1].startswith(f"{user_id},")

    # -------------------------------------------------------------
    # Step 7: Prediction with History & Cache Invalidation/Hit
    # -------------------------------------------------------------
    pred_payload = {
        "user_id": user_id,
        "top_k": 5,
        "current_lat": 12.9712,
        "current_lon": 77.6098,
        "include_heatmap": True,
        "include_features": True,
    }

    # First call: Uncached inference
    p_res1 = client.post("/predict", json=pred_payload)
    assert p_res1.status_code == 200, p_res1.text
    p_data1 = p_res1.json()
    assert p_data1["is_cold_start"] is False
    assert p_data1["cache_hit"] is False
    assert p_data1["latency_ms"] < 300.0
    assert len(p_data1["predictions"]) == 5
    assert len(p_data1["heatmap_cells"]) > 0
    assert p_data1["context_features"] is not None
    pred_id = p_data1["prediction_id"]

    # Second call: TTL Cache hit (< 50ms)
    p_res2 = client.post("/predict", json=pred_payload)
    assert p_res2.status_code == 200
    p_data2 = p_res2.json()
    assert p_data2["cache_hit"] is True
    assert p_data2["latency_ms"] < 50.0

    # -------------------------------------------------------------
    # Step 8: Submit Feedback & Validate Metrics Update
    # -------------------------------------------------------------
    fb_res = client.post("/feedback", json={
        "prediction_id": pred_id,
        "is_correct": True,
        "comment": "E2E journey validation feedback",
    })
    assert fb_res.status_code == 201, fb_res.text

    metrics_res = client.get("/metrics")
    assert metrics_res.status_code == 200
    metrics_data = metrics_res.json()
    assert metrics_data["total_predictions_logged"] > 0
    assert metrics_data["total_feedback_received"] > 0

    # -------------------------------------------------------------
    # Step 9: Batch Prediction Job
    # -------------------------------------------------------------
    batch_res = client.post("/predict/batch", json={"user_ids": [user_id], "top_k": 3})
    assert batch_res.status_code == 202
    job_id = batch_res.json()["job_id"]

    # Poll status
    for _ in range(10):
        b_poll = client.get(f"/predict/batch/{job_id}")
        assert b_poll.status_code == 200
        if b_poll.json()["status"] == "completed":
            break
        time.sleep(0.05)
    assert b_poll.json()["status"] == "completed"
    assert str(user_id) in b_poll.json()["results"]

    # -------------------------------------------------------------
    # Step 10: Right to be Forgotten (Account & Data Deletion)
    # -------------------------------------------------------------
    del_res = client.delete("/privacy/my-data?delete_account=true", headers=headers)
    assert del_res.status_code == 200, del_res.text
    del_data = del_res.json()
    assert del_data["status"] == "purged"
    assert del_data["records_deleted"]["check_ins"] == 3

    # Verify user can no longer log in
    login_attempt = client.post("/auth/login", json={"email": test_email, "password": test_password})
    assert login_attempt.status_code == 401

    # Verify clean DB state (user gone)
    with SessionLocal() as db:
        u = db.query(User).filter(User.email == test_email).first()
        assert u is None
