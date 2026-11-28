import math
from collections import defaultdict
from typing import Any, Dict, List, Optional
from sqlalchemy.orm import Session

try:
    from backend.app.core.spatial import haversine_km, h3_neighbors, h3_to_boundary_coords
    from backend.app.models.metrics import ModelMetric
    from backend.app.models.place import Place
    from ml_models.adapter import (
        BaseLocationPredictor,
        EnsembleRoutineAdapter,
        StatisticalMarkovAdapter,
        softmax,
    )
    from ml_models.ensemble_adapter import EnsembleLocationPredictor
except ImportError:
    from app.core.spatial import haversine_km, h3_neighbors, h3_to_boundary_coords
    from app.models.metrics import ModelMetric
    from app.models.place import Place
    from ml_models.adapter import (
        BaseLocationPredictor,
        EnsembleRoutineAdapter,
        StatisticalMarkovAdapter,
        softmax,
    )
    from ml_models.ensemble_adapter import EnsembleLocationPredictor


class ModelRegistry:
    """
    Singleton service managing versioned model adapters and hot-swapping.
    Supports in-process zero-downtime version activation.
    """
    _instance: Optional["ModelRegistry"] = None

    def __new__(cls) -> "ModelRegistry":
        if cls._instance is None:
            cls._instance = super(ModelRegistry, cls).__new__(cls)
            cls._instance._models = {}
            cls._instance._active_version = "v3.0"
            cls._instance._init_defaults()
        return cls._instance

    def _init_defaults(self):
        """Initializes default models with v3.0 production ensemble as default active model."""
        markov = StatisticalMarkovAdapter()
        ensemble_v2 = EnsembleRoutineAdapter()
        self.register(markov)
        self.register(ensemble_v2)

        try:
            ensemble_v3 = EnsembleLocationPredictor()
            self.register(ensemble_v3)
            self._active_version = "v3.0"
        except Exception as e:
            print(f"[ModelRegistry] Warning: v3.0 failed to load ({e}), falling back to v2.0")
            self._active_version = "v2.0"

    def register(self, predictor: BaseLocationPredictor):
        """Registers a model predictor by version and lowercased name."""
        self._models[predictor.model_version] = predictor
        self._models[predictor.model_name.lower()] = predictor

    def get_active_model(self) -> BaseLocationPredictor:
        """Returns the currently active model predictor."""
        return self._models.get(self._active_version, self._models.get("v3.0", self._models.get("v2.0")))

    def get_model(self, version_or_name: str) -> BaseLocationPredictor:
        """Looks up a model predictor by version string or model name."""
        key = version_or_name.strip()
        if key in self._models:
            return self._models[key]
        lower_key = key.lower()
        if lower_key in self._models:
            return self._models[lower_key]
        raise ValueError(
            f"Model '{version_or_name}' not found. Available versions: {[k for k in self._models if k.startswith('v')]}"
        )

    def set_active_version(self, version: str, db: Optional[Session] = None) -> Dict[str, Any]:
        """
        Hot-swaps the active model version in-memory and synchronizes
        the `is_active` flag in the SQLite `model_metrics` table.
        """
        model = self.get_model(version)
        self._active_version = model.model_version

        # Sync with SQLite model_metrics table if db session provided
        if db is not None:
            db.query(ModelMetric).update({ModelMetric.is_active: False})
            target = (
                db.query(ModelMetric)
                .filter(ModelMetric.model_version == model.model_version)
                .first()
            )
            if target:
                target.is_active = True
            db.commit()

        return {
            "status": "ok",
            "active_version": model.model_version,
            "active_model_name": model.model_name,
        }

    def list_models(self, db: Optional[Session] = None) -> List[Dict[str, Any]]:
        """Lists all registered models along with their offline benchmark metrics."""
        unique_models = {}
        for predictor in self._models.values():
            unique_models[predictor.model_version] = predictor

        results = []
        metrics_by_ver = {}
        if db is not None:
            for row in db.query(ModelMetric).all():
                metrics_by_ver[row.model_version] = row

        for ver, predictor in unique_models.items():
            db_row = metrics_by_ver.get(ver)
            results.append({
                "model_name": predictor.model_name,
                "model_version": ver,
                "is_active": (ver == self._active_version),
                "acc_at_1": db_row.acc_at_1 if db_row else 0.40,
                "acc_at_5": db_row.acc_at_5 if db_row else 0.70,
                "acc_at_10": db_row.acc_at_10 if db_row else 0.82,
                "mrr": db_row.mrr if db_row else 0.52,
                "avg_latency_ms": db_row.avg_latency_ms if db_row else 15.0,
            })
        return results


# Global singleton instance
model_registry = ModelRegistry()


def cold_start_predict(
    db: Session,
    top_k: int = 5,
    current_lat: Optional[float] = None,
    current_lon: Optional[float] = None,
    candidate_places: Optional[List[Any]] = None,
    city: Optional[str] = None,
) -> List[Dict[str, Any]]:
    """
    Fallback prediction engine for cold-start users (0 check-ins).
    Ranks venues by popularity count (from training data), weighted by proximity.
    Per-city fallback is applied when city or regional coordinates are known.
    """
    places = candidate_places if candidate_places is not None else db.query(Place).all()
    if not places:
        return []

    # Detect city from coordinates or argument
    city_tag = city
    if not city_tag and current_lat is not None and current_lon is not None:
        if 38.0 <= current_lat <= 43.0 and -77.0 <= current_lon <= -71.0:
            city_tag = "NYC"
        elif 33.0 <= current_lat <= 38.0 and 137.0 <= current_lon <= 143.0:
            city_tag = "TKY"
        elif 12.0 <= current_lat <= 14.0 and 77.0 <= current_lon <= 79.0:
            city_tag = "Bengaluru"

    # Default coordinates and city label
    if city_tag == "NYC":
        c_lat = current_lat if current_lat is not None else 40.7580
        c_lon = current_lon if current_lon is not None else -73.9855
        city_label = "NYC"
    elif city_tag in ("TKY", "Tokyo"):
        c_lat = current_lat if current_lat is not None else 35.6895
        c_lon = current_lon if current_lon is not None else 139.6917
        city_label = "Tokyo"
    else:
        # Fallback to coordinates if given or default NYC
        c_lat = current_lat if current_lat is not None else 40.7580
        c_lon = current_lon if current_lon is not None else -73.9855
        city_label = "Global"

    # Filter candidate places by city if city is known and venues are localized
    if city_tag in ("NYC", "TKY"):
        city_places = [
            p for p in places if (
                (city_tag == "NYC" and -77.0 <= p.lon <= -71.0 and 38.0 <= p.lat <= 43.0) or
                (city_tag == "TKY" and 137.0 <= p.lon <= 143.0 and 33.0 <= p.lat <= 38.0)
            )
        ]
        if city_places:
            places = city_places

    scored = []
    for p in places:
        dist_km = haversine_km(c_lat, c_lon, p.lat, p.lon)
        inv_dist = 1.0 / (dist_km + 0.5)
        # Score combines popularity and distance
        score = math.log1p(p.popularity_count + 1) * (1.5 * inv_dist + 0.5)

        explanations = [
            {
                "feature": "cold_start_popularity",
                "value": p.popularity_count,
                "impact": 5.0,
                "label": f"Popular {city_label} venue (cold-start fallback for new user)",
            },
            {
                "feature": "venue_category",
                "value": p.category,
                "impact": 3.0,
                "label": f"Prominent {p.category} destination",
            },
            {
                "feature": "proximity",
                "value": f"{dist_km:.2f} km",
                "impact": 2.0,
                "label": f"{dist_km:.2f} km from user location" if current_lat is not None else "Central location",
            },
        ]

        scored.append({
            "place_id": p.place_id,
            "name": p.name,
            "category": p.category,
            "lat": p.lat,
            "lon": p.lon,
            "h3_cell": p.h3_cell,
            "distance_km": round(dist_km, 3),
            "raw_score": score,
            "explanations": explanations,
        })

    scored.sort(key=lambda x: x["raw_score"], reverse=True)
    top_results = scored[:top_k]

    probs = softmax([c["raw_score"] for c in top_results], temperature=1.5)
    for i, c in enumerate(top_results):
        c["prob"] = probs[i]
        del c["raw_score"]

    return top_results


def build_h3_heatmap(
    predictions: List[Dict[str, Any]], places_map: Optional[Dict[str, Any]] = None
) -> List[Dict[str, Any]]:
    """
    Constructs an H3 hexagonal confidence heatmap overlay from top-K predictions:
    1. Aggregates probabilities by central H3 cells.
    2. Spreads confidence to 1-ring neighbor cells with gentle spatial decay.
    3. Attaches exact Leaflet polygon boundary coordinates [[lat, lon], ...].
    """
    if not predictions:
        return []

    cell_weights: Dict[str, float] = defaultdict(float)
    for pred in predictions:
        h3_cell = pred.get("h3_cell")
        prob = pred.get("prob", 0.0)
        if h3_cell:
            cell_weights[h3_cell] += prob

    # Spread heat to 1-ring neighbors with decay factor (0.3)
    combined_weights: Dict[str, float] = defaultdict(float)
    for center_cell, w in cell_weights.items():
        combined_weights[center_cell] += w
        try:
            neighbors = h3_neighbors(center_cell, k=1)
            for n_cell in neighbors:
                if n_cell != center_cell:
                    combined_weights[n_cell] += round(w * 0.25, 4)
        except Exception:
            continue

    # Generate polygon boundaries
    heatmap_cells = []
    for cell, weight in combined_weights.items():
        try:
            coords = h3_to_boundary_coords(cell)
            heatmap_cells.append({
                "h3_cell": cell,
                "weight": round(weight, 4),
                "polygon": coords,
            })
        except Exception:
            continue

    heatmap_cells.sort(key=lambda x: x["weight"], reverse=True)
    return heatmap_cells
