import threading
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy import case, func
from sqlalchemy.orm import Session

try:
    from backend.app.models.feedback import Feedback
    from backend.app.models.prediction import PredictionLog
    from backend.app.services.model_registry import model_registry
except ImportError:
    from app.models.feedback import Feedback
    from app.models.prediction import PredictionLog
    from app.services.model_registry import model_registry

_ab_lock = threading.RLock()
_ab_enabled: bool = False


def is_ab_testing_enabled() -> bool:
    """Returns True if A/B deterministic traffic splitting is active."""
    global _ab_enabled
    with _ab_lock:
        return _ab_enabled


def set_ab_testing_enabled(enabled: bool) -> bool:
    """Enables or disables global A/B testing."""
    global _ab_enabled
    with _ab_lock:
        _ab_enabled = enabled
        return _ab_enabled


def assign_ab_variant(
    user_id: int, model_override: Optional[str] = None
) -> Tuple[str, str]:
    """
    Deterministic traffic routing:
    - If model_override is passed, honor it and mark variant as 'override'.
    - For benchmark Foursquare population (user_id >= 10), routes directly to active model (v3.0).
    - If A/B testing is enabled:
        * Even user_id -> Variant A (active production model: v3.0)
        * Odd user_id  -> Variant B (challenger baseline: v2.0)
    - If disabled, routes 100% traffic to active model in ModelRegistry.
    Returns: (ab_variant, model_version)
    """
    if model_override and model_override.strip():
        override_clean = model_override.strip().lower()
        if "v3" in override_clean or "3way" in override_clean or "xgb" in override_clean or "gru" in override_clean:
            return "override", "v3.0"
        elif "v2" in override_clean or "routine" in override_clean:
            return "override", "v2.0"
        elif "v1" in override_clean or "markov" in override_clean:
            return "override", "v1.0"
        return "override", model_override.strip()

    active = model_registry.get_active_model()

    # Benchmark population users (user_id >= 10) always run on the active model
    if user_id >= 10:
        return "production", active.model_version

    if not is_ab_testing_enabled():
        return "production", active.model_version

    # Deterministic split based on demo user ID parity
    challenger = "v2.0" if active.model_version != "v2.0" else "v1.0"
    if user_id % 2 == 0:
        return "A", active.model_version
    else:
        return "B", challenger


def get_ab_summary(db: Session) -> List[Dict[str, Any]]:
    """
    Aggregates predictions_log joined with feedback to compute live accuracy,
    sample volume, and average latency per A/B variant and model version.
    """
    # 1. Total predictions & average latency per variant + version
    pred_stats = (
        db.query(
            PredictionLog.ab_variant,
            PredictionLog.model_version,
            func.count(PredictionLog.id).label("total_preds"),
            func.avg(PredictionLog.latency_ms).label("avg_lat"),
        )
        .group_by(PredictionLog.ab_variant, PredictionLog.model_version)
        .all()
    )

    # 2. Feedback counts and correct counts per variant + version
    fb_stats = (
        db.query(
            PredictionLog.ab_variant,
            PredictionLog.model_version,
            func.count(Feedback.id).label("fb_count"),
            func.sum(case((Feedback.is_correct == True, 1), else_=0)).label("correct_count"),
        )
        .join(Feedback, Feedback.prediction_id == PredictionLog.id)
        .group_by(PredictionLog.ab_variant, PredictionLog.model_version)
        .all()
    )

    fb_map = {
        (row[0], row[1]): {
            "feedback_count": row[2] or 0,
            "correct_count": row[3] or 0,
        }
        for row in fb_stats
    }

    summary = []
    for var, ver, total, avg_lat in pred_stats:
        fb_info = fb_map.get((var, ver), {"feedback_count": 0, "correct_count": 0})
        fb_cnt = fb_info["feedback_count"]
        corr_cnt = fb_info["correct_count"]
        acc_pct = round((corr_cnt / fb_cnt) * 100.0, 2) if fb_cnt > 0 else 0.0

        summary.append({
            "ab_variant": var,
            "model_version": ver,
            "total_predictions": total or 0,
            "feedback_count": fb_cnt,
            "correct_count": corr_cnt,
            "live_accuracy_pct": acc_pct,
            "avg_latency_ms": round(float(avg_lat or 0.0), 2),
        })

    summary.sort(key=lambda x: (x["ab_variant"], x["model_version"]))
    return summary
