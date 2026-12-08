"""
backend/tests/test_step13_v3_ensemble.py
Unit and integration tests for the v3.0 3-way ensemble (XGBoost, GRU, Markov+User).
"""
from types import SimpleNamespace

import pytest

from backend.app.api.routes import predictions as predictions_route
from backend.app.core.cache import prediction_cache
from backend.app.schemas.prediction import PredictRequest
from backend.app.services.feature_builder import FeatureBuilderResult
from backend.app.services.model_registry import ModelRegistry
from ml_models.ensemble_adapter import EnsembleLocationPredictor


def test_v3_ensemble_singleton_and_version():
    """Verifies that EnsembleLocationPredictor initializes cleanly and is a singleton."""
    p1 = EnsembleLocationPredictor()
    p2 = EnsembleLocationPredictor()
    assert p1 is p2
    assert p1.model_version == "v3.0"
    assert p1.model_name == "ensemble_3way"
    assert p1.is_stub is False


def test_v3_ensemble_in_vocab_prediction():
    """Verifies in-vocabulary prediction produces top-k results with probabilities and explanations."""
    predictor = EnsembleLocationPredictor()
    ctx = {
        "user_id": "NYC_10",
        "city": "NYC",
        "current_place_id": "3fd66200f964a52035e41ee3",
        "current_lat": 40.731698,
        "current_lon": -73.989226,
        "category": "Music Venue",
        "timestamp": "2026-11-28T18:00:00Z",
    }
    preds = predictor.predict(ctx, {}, {}, top_k=5, explain=True)
    assert len(preds) == 5
    top1 = preds[0]
    assert "place_id" in top1
    assert "prob" in top1
    assert "distance_km" in top1
    assert top1["is_cold_start"] is False
    assert len(top1["explanations"]) == 8

    # Probs sum to reasonable positive value
    prob_sum = sum(p["prob"] for p in preds)
    assert 0.0 < prob_sum <= 1.05


def test_v3_ensemble_cold_start_fallback():
    """Verifies that unknown users or places outside NYC/Tokyo receive graceful popularity fallback."""
    predictor = EnsembleLocationPredictor()
    ctx = {
        "user_id": "unknown_user_9999",
        "city": "Bengaluru",
        "current_place_id": "unknown_venue_xyz",
        "current_lat": 12.9716,
        "current_lon": 77.5946,
    }
    preds = predictor.predict(ctx, {}, {}, top_k=5)
    assert len(preds) == 5
    assert preds[0]["is_cold_start"] is True
    assert "Outside model coverage" in preds[0]["fallback_reason"]


@pytest.mark.parametrize(
    ("feature_cold_start", "prediction_cold_start", "expected"),
    [
        pytest.param(False, True, True, id="out-of-vocabulary-venue"),
        pytest.param(False, False, False, id="in-vocabulary-venue"),
        pytest.param(True, True, True, id="zero-check-in-user"),
    ],
)
def test_predict_cold_start_flag_matches_cached_response(
    monkeypatch, feature_cold_start, prediction_cold_start, expected
):
    """Keep first and cached flags aligned for OOV, in-vocab, and new users."""
    user_id = 987654 + int(feature_cold_start) * 10 + int(prediction_cold_start)
    prediction_cache.clear()

    class FakeQuery:
        def filter(self, *_args):
            return self

        def first(self):
            return SimpleNamespace(name="Bengaluru demo user")

    class FakeSession:
        def query(self, _model):
            return FakeQuery()

        def add(self, _record):
            pass

        def commit(self):
            pass

    class FakePredictionLog:
        id = 123

        def __init__(self, **_kwargs):
            pass

    class OutOfVocabularyModel:
        model_name = "ensemble_3way"
        model_version = "v3.0"

        def predict(self, *_args, **_kwargs):
            return predictions

    predictions = [
        {
            "place_id": "bengaluru-test-venue",
            "name": "Bengaluru venue",
            "category": "Unknown",
            "lat": 12.9716,
            "lon": 77.5946,
            "h3_cell": "test-cell",
            "prob": 1.0,
            "distance_km": 0.0,
            "explanations": [],
            "is_cold_start": prediction_cold_start,
        }
    ]

    feature_result = FeatureBuilderResult(
        is_cold_start=feature_cold_start,
        context_features={"current_place_id": "bengaluru-oov-venue"},
        candidate_features={},
    )
    monkeypatch.setattr(predictions_route, "PredictionLog", FakePredictionLog)
    monkeypatch.setattr(
        predictions_route.FeatureBuilder, "get_candidate_places", lambda _db: ([], {})
    )
    monkeypatch.setattr(
        predictions_route.FeatureBuilder,
        "build_features",
        lambda **_kwargs: feature_result,
    )
    monkeypatch.setattr(
        predictions_route.model_registry,
        "get_model",
        lambda _version: OutOfVocabularyModel(),
    )
    monkeypatch.setattr(
        predictions_route,
        "cold_start_predict",
        lambda *_args, **_kwargs: predictions,
    )

    request = PredictRequest(user_id=user_id, top_k=1, model_override="v3.0")
    db = FakeSession()
    try:
        first = predictions_route.predict_next_location(request, db=db)
        cached = predictions_route.predict_next_location(request, db=db)

        assert first.is_cold_start is expected
        assert first.cache_hit is False
        assert cached.is_cold_start is expected
        assert cached.cache_hit is True
    finally:
        prediction_cache.clear()


def test_model_registry_hot_swap_v3():
    """Verifies ModelRegistry has v3.0 as default and hot-swaps between v3.0, v2.0, and v1.0."""
    reg = ModelRegistry()
    assert reg.get_active_model().model_version == "v3.0"

    # Switch to v1.0
    res1 = reg.set_active_version("v1.0")
    assert res1["active_version"] == "v1.0"
    assert reg.get_active_model().model_version == "v1.0"

    # Switch back to v3.0
    res3 = reg.set_active_version("v3.0")
    assert res3["active_version"] == "v3.0"
    assert reg.get_active_model().model_version == "v3.0"
