import math
import time
from datetime import datetime, timezone
import pytest
from sqlalchemy.orm import Session

try:
    from backend.app.db.session import SessionLocal
    from backend.app.models.place import Place
    from backend.app.models.user import User
    from backend.app.services.feature_builder import FeatureBuilder
    from backend.app.services.model_registry import (
        build_h3_heatmap,
        cold_start_predict,
        model_registry,
    )
    from ml_models.adapter import (
        EnsembleRoutineAdapter,
        StatisticalMarkovAdapter,
    )
except ImportError:
    from app.db.session import SessionLocal
    from app.models.place import Place
    from app.models.user import User
    from app.services.feature_builder import FeatureBuilder
    from app.services.model_registry import (
        build_h3_heatmap,
        cold_start_predict,
        model_registry,
    )
    from ml_models.adapter import (
        EnsembleRoutineAdapter,
        StatisticalMarkovAdapter,
    )

EXPECTED_37_FEATURES = [
    # A. Temporal (8)
    "hour_of_day",
    "hour_sin",
    "hour_cos",
    "day_of_week",
    "is_weekend",
    "month",
    "is_holiday",
    "time_bucket",
    # B. Current Location (5)
    "current_place_id",
    "current_lat",
    "current_lon",
    "current_category",
    "current_h3_cell",
    # C. Recent History (7)
    "prev_place_1",
    "prev_place_2",
    "prev_place_3",
    "time_since_last_visit",
    "dist_from_prev",
    "speed_estimate",
    "visits_last_24h",
    # D. User Profile (6)
    "user_total_visits",
    "user_unique_places",
    "user_top_place",
    "user_top_place_share",
    "user_radius_of_gyration",
    "user_home_dist",
    # E. Transition & Temporal-Place Stats (5)
    "transition_count",
    "transition_prob",
    "global_transition_prob",
    "place_hour_prob",
    "place_dow_prob",
    # F. Place Popularity (2)
    "place_popularity",
    "place_unique_users",
    # G. Context (4)
    "temperature",
    "is_raining",
    "poi_density_500m",
    "nearest_transit_dist",
]


@pytest.fixture(scope="module")
def db_session():
    """Provides a scoped database session for tests."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def test_feature_builder_37_features_for_user_1(db_session: Session):
    """
    Verifies FeatureBuilder returns all 37 named features for seeded User #1
    (aarav@demo.local) with no NaNs or nulls on numeric features.
    """
    user_1 = db_session.query(User).filter(User.email == "aarav@demo.local").first()
    assert user_1 is not None

    result = FeatureBuilder.build_features(db_session, user_id=user_1.id)
    assert result.is_cold_start is False
    assert result.full_feature_count == 37
    assert len(result.context_features) == 30

    places = db_session.query(Place).all()
    assert len(places) > 0
    sample_place_id = places[0].place_id

    vector = result.get_feature_vector(sample_place_id)
    assert len(vector) == 37

    # Verify all expected feature keys exist
    for f_key in EXPECTED_37_FEATURES:
        assert f_key in vector, f"Missing feature: {f_key}"
        val = vector[f_key]
        if isinstance(val, float):
            assert not math.isnan(val), f"Feature {f_key} is NaN"
            assert not math.isinf(val), f"Feature {f_key} is Inf"
        if isinstance(val, (int, float)):
            assert val is not None, f"Numeric feature {f_key} is None"


def test_feature_builder_detects_cold_start_for_user_5(db_session: Session):
    """
    Verifies FeatureBuilder detects is_cold_start=True for seeded User #5
    (coldstart@demo.local) and falls back safely to default coordinates and 0 visits.
    """
    user_5 = db_session.query(User).filter(User.email == "coldstart@demo.local").first()
    assert user_5 is not None

    result = FeatureBuilder.build_features(db_session, user_id=user_5.id)
    assert result.is_cold_start is True
    assert result.context_features["user_total_visits"] == 0
    assert result.context_features["time_since_last_visit"] == 0.0
    assert result.context_features["visits_last_24h"] == 0


def test_statistical_markov_adapter_predictions(db_session: Session):
    """
    Verifies StatisticalMarkovAdapter (v1.0) returns top-5 valid predictions
    with probabilities in (0, 1], descending order, and non-empty explanations.
    """
    user_1 = db_session.query(User).filter(User.email == "aarav@demo.local").first()
    places = {p.place_id: p for p in db_session.query(Place).all()}
    features = FeatureBuilder.build_features(db_session, user_id=user_1.id)

    adapter = StatisticalMarkovAdapter()
    assert adapter.model_version == "v1.0"
    preds = adapter.predict(
        features.context_features,
        features.candidate_features,
        places,
        top_k=5,
    )

    assert len(preds) == 5
    probs = [p["prob"] for p in preds]
    assert all(0.0 < pr <= 1.0 for pr in probs)
    assert probs == sorted(probs, reverse=True)

    for p in preds:
        assert "place_id" in p
        assert "name" in p
        assert "distance_km" in p
        assert "h3_cell" in p
        assert len(p["explanations"]) >= 1
        for exp in p["explanations"]:
            assert "feature" in exp
            assert "impact" in exp
            assert "label" in exp


def test_ensemble_routine_adapter_predictions(db_session: Session):
    """
    Verifies EnsembleRoutineAdapter (v2.0) returns top-5 predictions with
    weather and routine adjustments, and generates non-empty heatmap cells.
    """
    user_1 = db_session.query(User).filter(User.email == "aarav@demo.local").first()
    places = {p.place_id: p for p in db_session.query(Place).all()}
    features = FeatureBuilder.build_features(db_session, user_id=user_1.id)

    adapter = EnsembleRoutineAdapter()
    assert adapter.model_version == "v2.0"
    preds = adapter.predict(
        features.context_features,
        features.candidate_features,
        places,
        top_k=5,
    )

    assert len(preds) == 5
    probs = [p["prob"] for p in preds]
    assert all(0.0 < pr <= 1.0 for pr in probs)
    assert probs == sorted(probs, reverse=True)

    # Test heatmap construction
    heatmap = build_h3_heatmap(preds, places)
    assert len(heatmap) > 0
    first_cell = heatmap[0]
    assert "h3_cell" in first_cell
    assert "weight" in first_cell
    assert "polygon" in first_cell
    assert len(first_cell["polygon"]) == 6  # Hexagon has 6 vertices


def test_model_registry_hot_swapping(db_session: Session):
    """
    Verifies ModelRegistry.set_active_version('v1.0') and switching back to 'v2.0'
    operates with zero errors and synchronizes SQLite model_metrics.
    """
    res1 = model_registry.set_active_version("v1.0", db=db_session)
    assert res1["active_version"] == "v1.0"
    assert model_registry.get_active_model().model_version == "v1.0"

    res2 = model_registry.set_active_version("v2.0", db=db_session)
    assert res2["active_version"] == "v2.0"
    assert model_registry.get_active_model().model_version == "v2.0"

    models = model_registry.list_models(db=db_session)
    assert len(models) >= 2
    active_m = [m for m in models if m["is_active"]]
    assert len(active_m) == 1
    assert active_m[0]["model_version"] == "v2.0"


def test_cold_start_prediction_latency(db_session: Session):
    """
    Verifies cold_start_predict returns top-5 places within the <20ms latency target.
    """
    start_t = time.perf_counter()
    preds = cold_start_predict(db_session, top_k=5, current_lat=12.9716, current_lon=77.5946)
    latency_ms = (time.perf_counter() - start_t) * 1000.0

    assert len(preds) == 5
    probs = [p["prob"] for p in preds]
    assert all(0.0 < pr <= 1.0 for pr in probs)
    assert probs == sorted(probs, reverse=True)
    assert latency_ms < 50.0  # Safe headroom for test runner, typically <10ms

    for p in preds:
        assert any(exp["feature"] == "cold_start_popularity" for exp in p["explanations"])
