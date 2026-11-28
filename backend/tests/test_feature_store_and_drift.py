"""
backend/tests/test_feature_store_and_drift.py
Verification suite for:
1. Feature store strict TRAIN filtering and immunity to val/test rows.
2. Drift baseline matching direct ground-truth recomputations.
3. City-aware cold-start fallbacks (NYC vs Tokyo).
4. Statistical drift monitoring for NYC and Tokyo users.
"""
from collections import Counter
from datetime import datetime, timezone
import json
import pytest

from backend.app.db.session import SessionLocal
from backend.app.models.checkin import CheckIn
from backend.app.models.feature_store import FeatureStore
from backend.app.models.place import Place
from backend.app.services.drift_monitor import (
    clear_drift_baseline_cache,
    compute_data_drift,
    get_train_baseline,
)
from backend.app.services.model_registry import cold_start_predict
from ml_models.ensemble_adapter import EnsembleLocationPredictor
from scripts.data_pipeline import rebuild_feature_store


@pytest.fixture
def db():
    session = SessionLocal()
    yield session
    session.rollback()
    session.close()


def test_feature_store_ignores_val_and_test_rows(db):
    """
    Test 1: Verify feature_store ignores val/test rows.
    Inserts a 'val' check-in for a place, runs rebuild_feature_store,
    and asserts popularity and feature store entries remain completely unchanged.
    """
    test_place_id = "3fd66200f964a52035e41ee3"
    place = db.query(Place).filter(Place.place_id == test_place_id).first()
    assert place is not None, f"Place {test_place_id} must exist in places table"

    initial_popularity = place.popularity_count
    initial_unique_users = place.unique_users_count

    fs_row = (
        db.query(FeatureStore)
        .filter(
            FeatureStore.entity_type == "place_stats",
            FeatureStore.entity_key == test_place_id,
        )
        .first()
    )
    assert fs_row is not None
    initial_fs_payload = json.loads(fs_row.payload_json)

    # Insert a synthetic validation row
    val_checkin = CheckIn(
        user_id=1,
        place_id=test_place_id,
        lat=place.lat,
        lon=place.lon,
        h3_cell=place.h3_cell or "882681a339fffff",
        timestamp=datetime.now(timezone.utc),
        split_tag="val",
    )
    db.add(val_checkin)
    db.commit()

    try:
        # Re-run feature store rebuild
        rebuild_counts = rebuild_feature_store(db)
        assert rebuild_counts["place_stats"] > 0

        # Query updated place and feature_store row
        db.expire_all()
        refreshed_place = db.query(Place).filter(Place.place_id == test_place_id).first()
        refreshed_fs = (
            db.query(FeatureStore)
            .filter(
                FeatureStore.entity_type == "place_stats",
                FeatureStore.entity_key == test_place_id,
            )
            .first()
        )
        refreshed_fs_payload = json.loads(refreshed_fs.payload_json)

        # Popularity must remain strictly unchanged
        assert refreshed_place.popularity_count == initial_popularity, (
            f"Leakage detected: popularity changed from {initial_popularity} to {refreshed_place.popularity_count}"
        )
        assert refreshed_place.unique_users_count == initial_unique_users
        assert refreshed_fs_payload["popularity_count"] == initial_fs_payload["popularity_count"]
        assert refreshed_fs_payload["unique_users_count"] == initial_fs_payload["unique_users_count"]

    finally:
        # Clean up inserted val row and restore clean state
        db.delete(val_checkin)
        db.commit()
        rebuild_feature_store(db)


def test_drift_baseline_matches_direct_recomputation(db):
    """
    Test 2: Verify drift baseline matches a direct ground-truth recomputation
    from the raw CheckIn records where split_tag == 'train'.
    """
    clear_drift_baseline_cache()

    # Direct query of train check-ins
    direct_rows = (
        db.query(CheckIn.place_id, CheckIn.timestamp)
        .filter(CheckIn.split_tag == "train")
        .all()
    )
    assert len(direct_rows) > 0, "Database must contain training rows"

    direct_total = len(direct_rows)
    direct_hours = dict(Counter(r[1].hour for r in direct_rows))
    direct_places = set(r[0] for r in direct_rows)

    # Retrieve system drift baseline
    baseline = get_train_baseline(db, city=None)

    assert baseline["total_samples"] == direct_total, (
        f"Baseline total {baseline['total_samples']} != direct {direct_total}"
    )
    assert baseline["place_count"] == len(direct_places)
    assert baseline["place_ids"] == direct_places
    assert baseline["hour_counts"] == direct_hours


def test_city_aware_cold_start_fallback(db):
    """
    Test 3: Verify cold start fallback provides localized high-popularity venues
    per city (NYC vs Tokyo).
    """
    predictor = EnsembleLocationPredictor()
    places_map = {p.place_id: p for p in db.query(Place).all()}

    # NYC fallback
    nyc_results = predictor._cold_start_fallback(
        c_lat=40.7580,
        c_lon=-73.9855,
        top_k=5,
        places_map=places_map,
        reason="Test NYC Cold Start",
        city="NYC",
    )
    assert len(nyc_results) == 5
    assert all(r["city"] == "NYC" for r in nyc_results), "All venues must be NYC"
    assert nyc_results[0]["place_id"] == "42911d00f964a520f5231fe3", "Top NYC venue must be Grand Central Station"

    # Tokyo fallback
    tky_results = predictor._cold_start_fallback(
        c_lat=35.6895,
        c_lon=139.6917,
        top_k=5,
        places_map=places_map,
        reason="Test Tokyo Cold Start",
        city="TKY",
    )
    assert len(tky_results) == 5
    assert all(r["city"] == "TKY" for r in tky_results), "All venues must be Tokyo"
    assert tky_results[0]["place_id"] == "4b19f917f964a520abe623e3", "Top Tokyo venue must be Shinjuku Station"

    # Model registry cold-start predict helper
    nyc_registry_preds = cold_start_predict(db, top_k=5, current_lat=40.75, current_lon=-73.98, city="NYC")
    assert len(nyc_registry_preds) == 5
    assert any("NYC" in str(exp.get("label", "")) for exp in nyc_registry_preds[0]["explanations"])


def test_system_drift_nyc_and_tokyo_users(db):
    """
    Test 4: Verify /system/drift computes realistic metrics for NYC and Tokyo users.
    """
    # NYC user
    nyc_report = compute_data_drift(db, user_id="NYC_10")
    assert nyc_report["status"] in ("HEALTHY", "WARNING", "DRIFT_DETECTED")
    assert nyc_report["city"] == "NYC"
    assert nyc_report["baseline_samples"] >= 27550
    assert nyc_report["target_samples"] > 0
    assert 0.0 <= nyc_report["category_tvd"] <= 1.0
    assert 0.0 <= nyc_report["unseen_place_rate"] <= 1.0

    # Tokyo user
    tky_report = compute_data_drift(db, user_id="TKY_10")
    assert tky_report["status"] in ("HEALTHY", "WARNING", "DRIFT_DETECTED")
    assert tky_report["city"] == "TKY"
    assert tky_report["baseline_samples"] >= 154116
    assert tky_report["target_samples"] > 0
    assert 0.0 <= tky_report["category_tvd"] <= 1.0
    assert 0.0 <= tky_report["unseen_place_rate"] <= 1.0

    # Global system drift
    global_report = compute_data_drift(db)
    assert global_report["status"] in ("HEALTHY", "WARNING")
    assert global_report["baseline_samples"] >= 182670
    assert global_report["target_samples"] >= 47000
    assert global_report["unseen_place_rate"] == 0.0


def test_model_metrics_strictly_test_set_final(db):
    """
    Test 5: Verify model_metrics table contains ONLY delivered rows with source='test_set_final'.
    Ensures zero synthetic demo rows exist in model_metrics.
    """
    from backend.app.models.metrics import ModelMetric
    rows = db.query(ModelMetric).all()
    assert len(rows) == 7, f"Expected exactly 7 delivered benchmark rows, found {len(rows)}"
    for r in rows:
        assert r.source == "test_set_final", f"Row {r.model_name} has invalid source '{r.source}', expected 'test_set_final'"
        assert r.acc_at_1 > 0.0
        assert r.acc_at_5 > 0.0
        assert r.acc_at_10 > 0.0
        assert r.mrr > 0.0
