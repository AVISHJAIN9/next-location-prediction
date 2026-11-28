import math
from abc import ABC, abstractmethod
from typing import Any, Dict, List, Optional

try:
    from backend.app.core.spatial import haversine_km
except ImportError:
    from app.core.spatial import haversine_km


def softmax(scores: List[float], temperature: float = 1.0) -> List[float]:
    """Computes temperature-scaled softmax probabilities."""
    if not scores:
        return []
    max_s = max(scores)
    exp_scores = [math.exp((s - max_s) / max(0.01, temperature)) for s in scores]
    sum_exp = sum(exp_scores)
    if sum_exp <= 0:
        return [1.0 / len(scores)] * len(scores)
    return [round(e / sum_exp, 4) for e in exp_scores]


class BaseLocationPredictor(ABC):
    """
    Abstract Base Class defining the pluggable model interface contract.
    Both local statistical heuristics and trained external AI models
    (ONNX, XGBoost, PyTorch) conform to this exact signature.
    """
    model_name: str
    model_version: str

    @abstractmethod
    def predict(
        self,
        context_features: Dict[str, Any],
        candidate_features: Dict[str, Dict[str, Any]],
        places_map: Dict[str, Any],
        top_k: int = 5,
    ) -> List[Dict[str, Any]]:
        """
        Executes model inference over candidate places given contextual features.
        Returns a ranked list of top-K prediction dictionaries.
        """
        pass


class StatisticalMarkovAdapter(BaseLocationPredictor):
    """
    Model Version: v1.0 / Markov Transition Baseline
    Deterministic, high-speed, zero-dependency baseline:
    - Combines user transition probabilities, place-hour priors, place-dow priors,
      inverse spatial distance, and place popularity.
    - Applies calibrated softmax normalization.
    - Excludes staying at the identical current venue unless it is the only candidate.
    - Generates top 4 SHAP-style explainability factor attributions.
    """
    model_name: str = "StatisticalMarkovAdapter"
    model_version: str = "v1.0"

    def predict(
        self,
        context_features: Dict[str, Any],
        candidate_features: Dict[str, Dict[str, Any]],
        places_map: Dict[str, Any],
        top_k: int = 5,
    ) -> List[Dict[str, Any]]:
        c_lat = context_features.get("current_lat", 12.9716)
        c_lon = context_features.get("current_lon", 77.5946)
        c_place_id = context_features.get("current_place_id")

        scored_candidates = []
        for pid, p in places_map.items():
            c_feats = candidate_features.get(pid, {})
            dist_km = haversine_km(c_lat, c_lon, p.lat, p.lon)
            inv_dist = 1.0 / (dist_km + 0.3)

            t_prob = c_feats.get("transition_prob", 0.0)
            g_prob = c_feats.get("global_transition_prob", 0.0)
            h_prob = c_feats.get("place_hour_prob", 0.0)
            d_prob = c_feats.get("place_dow_prob", 0.0)
            pop = c_feats.get("place_popularity", 0)

            # Weightings
            w_trans = 5.0 * t_prob if t_prob > 0 else 2.5 * g_prob
            w_hour = 3.5 * h_prob
            w_dow = 2.0 * d_prob
            w_dist = 2.0 * inv_dist
            w_pop = 0.4 * math.log1p(pop)

            raw_score = w_trans + w_hour + w_dow + w_dist + w_pop

            # Avoid recommending staying at identical place if other venues exist
            if pid == c_place_id and len(places_map) > 1:
                raw_score -= 50.0

            # SHAP-style feature impact attributions
            explanations = [
                {
                    "feature": "transition_prob",
                    "value": round(t_prob if t_prob > 0 else g_prob, 3),
                    "impact": round(w_trans, 3),
                    "label": "Personal historical sequence" if t_prob > 0 else "Global transition pattern",
                },
                {
                    "feature": "place_hour_prob",
                    "value": round(h_prob, 3),
                    "impact": round(w_hour, 3),
                    "label": f"Time-of-day compatibility ({context_features.get('hour_of_day')}:00)",
                },
                {
                    "feature": "place_dow_prob",
                    "value": round(d_prob, 3),
                    "impact": round(w_dow, 3),
                    "label": f"Day-of-week affinity ({context_features.get('day_of_week')})",
                },
                {
                    "feature": "proximity",
                    "value": f"{dist_km:.2f} km",
                    "impact": round(w_dist, 3),
                    "label": f"{dist_km:.2f} km from current location",
                },
            ]
            explanations.sort(key=lambda x: x["impact"], reverse=True)

            scored_candidates.append({
                "place_id": pid,
                "name": p.name,
                "category": p.category,
                "lat": p.lat,
                "lon": p.lon,
                "h3_cell": p.h3_cell,
                "distance_km": round(dist_km, 3),
                "raw_score": raw_score,
                "explanations": explanations[:4],
            })

        # Sort by raw score descending and slice top-k
        scored_candidates.sort(key=lambda x: x["raw_score"], reverse=True)
        top_candidates = scored_candidates[:top_k]

        # Softmax calibrated probabilities over top-K slice
        probs = softmax([c["raw_score"] for c in top_candidates], temperature=1.5)
        for i, c in enumerate(top_candidates):
            c["prob"] = probs[i]
            del c["raw_score"]

        return top_candidates


class EnsembleRoutineAdapter(BaseLocationPredictor):
    """
    Model Version: v2.0 / Ensemble Mobility & Contextual Ranker
    Extends statistical transitions with:
    - Contextual time bucket constraints (Morning -> Office/University/Gym, Evening -> Cafe/Park/Restaurant).
    - Weather adjustments (is_raining boosts indoor categories and penalizes outdoor parks).
    - Weekend lifestyle shift (is_weekend boosts leisure & dining).
    - User top-place affinity weighting.
    - Softmax calibration and contextual SHAP explanations.
    """
    model_name: str = "EnsembleRoutineAdapter"
    model_version: str = "v2.0"

    def predict(
        self,
        context_features: Dict[str, Any],
        candidate_features: Dict[str, Dict[str, Any]],
        places_map: Dict[str, Any],
        top_k: int = 5,
    ) -> List[Dict[str, Any]]:
        c_lat = context_features.get("current_lat", 12.9716)
        c_lon = context_features.get("current_lon", 77.5946)
        c_place_id = context_features.get("current_place_id")
        time_bkt = context_features.get("time_bucket", "Afternoon")
        is_wknd = context_features.get("is_weekend", 0)
        is_rain = context_features.get("is_raining", False)
        top_place = context_features.get("user_top_place", "None")

        scored_candidates = []
        for pid, p in places_map.items():
            c_feats = candidate_features.get(pid, {})
            dist_km = haversine_km(c_lat, c_lon, p.lat, p.lon)
            inv_dist = 1.0 / (dist_km + 0.25)

            t_prob = c_feats.get("transition_prob", 0.0)
            g_prob = c_feats.get("global_transition_prob", 0.0)
            h_prob = c_feats.get("place_hour_prob", 0.0)
            d_prob = c_feats.get("place_dow_prob", 0.0)
            pop = c_feats.get("place_popularity", 0)

            # Core weights
            w_trans = 5.5 * t_prob if t_prob > 0 else 3.0 * g_prob
            w_hour = 4.0 * h_prob
            w_dow = 2.5 * d_prob
            w_dist = 2.2 * inv_dist
            w_pop = 0.5 * math.log1p(pop)

            # Routine & Time Bucket Adjustments
            w_routine = 0.0
            cat = p.category
            if time_bkt == "Morning":
                if cat in ("Metro Station", "Office", "University", "Gym"):
                    w_routine += 2.2
            elif time_bkt == "Afternoon":
                if cat in ("Cafe", "Restaurant", "Office", "University"):
                    w_routine += 1.8
            elif time_bkt == "Evening":
                if cat in ("Cafe", "Gym", "Restaurant", "Park", "Shopping Mall", "Metro Station"):
                    w_routine += 2.0
            elif time_bkt == "Night":
                if cat in ("Home", "Restaurant"):
                    w_routine += 3.0

            # Weekend lifestyle adjustments
            w_weekend = 0.0
            if is_wknd:
                if cat in ("Cafe", "Park", "Restaurant", "Shopping Mall", "Bookstore"):
                    w_weekend += 1.8
                elif cat in ("Office", "University"):
                    w_weekend -= 2.0
            else:
                if cat in ("Office", "University", "Metro Station"):
                    w_weekend += 1.5

            # Weather adjustment (Rain penalty on outdoor parks, boost on indoor venues)
            w_weather = 0.0
            if is_rain:
                if cat in ("Park",):
                    w_weather -= 3.5
                elif cat in ("Cafe", "Shopping Mall", "Bookstore", "Home", "Office"):
                    w_weather += 1.8

            # Favorite place affinity
            w_fav = 1.5 if pid == top_place else 0.0

            raw_score = (
                w_trans + w_hour + w_dow + w_dist + w_pop + w_routine + w_weekend + w_weather + w_fav
            )

            # Avoid recommending staying at identical place if other venues exist
            if pid == c_place_id and len(places_map) > 1:
                raw_score -= 50.0

            # Explainability factors
            explanations = [
                {
                    "feature": "transition_prob",
                    "value": round(t_prob if t_prob > 0 else g_prob, 3),
                    "impact": round(w_trans, 3),
                    "label": "Markov sequential transition",
                },
                {
                    "feature": "routine_compatibility",
                    "value": time_bkt,
                    "impact": round(w_routine, 3),
                    "label": f"{time_bkt} habitual venue profile ({cat})",
                },
                {
                    "feature": "weather_environment",
                    "value": "Rainy" if is_rain else "Clear",
                    "impact": round(w_weather, 3),
                    "label": "Indoor shelter preference (Rain)" if is_rain and w_weather > 0 else "Normal weather compatibility",
                },
                {
                    "feature": "spatial_distance",
                    "value": f"{dist_km:.2f} km",
                    "impact": round(w_dist, 3),
                    "label": f"{dist_km:.2f} km proximity to user",
                },
            ]
            explanations.sort(key=lambda x: x["impact"], reverse=True)

            scored_candidates.append({
                "place_id": pid,
                "name": p.name,
                "category": p.category,
                "lat": p.lat,
                "lon": p.lon,
                "h3_cell": p.h3_cell,
                "distance_km": round(dist_km, 3),
                "raw_score": raw_score,
                "explanations": explanations[:4],
            })

        scored_candidates.sort(key=lambda x: x["raw_score"], reverse=True)
        top_candidates = scored_candidates[:top_k]

        probs = softmax([c["raw_score"] for c in top_candidates], temperature=1.3)
        for i, c in enumerate(top_candidates):
            c["prob"] = probs[i]
            del c["raw_score"]

        return top_candidates
