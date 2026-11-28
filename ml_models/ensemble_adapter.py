"""
ml_models/ensemble_adapter.py
v3.0 Production Model Adapter: 3-Way Spatial Ensemble (XGBoost + GRU + Markov-User Blend).
Implements the BaseLocationPredictor contract with in-process zero-downtime hot swapping.
"""
import csv
import json
import os
import threading
from typing import Any, Dict, List, Optional, Tuple
import numpy as np
import torch
import torch.nn as nn
import xgboost as xgb

# Set OpenMP thread limit for macOS arm64 stability
os.environ["OMP_NUM_THREADS"] = "1"

try:
    from backend.app.core.spatial import haversine_km, latlng_to_h3
    from ml_models.adapter import BaseLocationPredictor
    from ml_models.features_v3 import FEATURE_NAMES, V3FeatureExtractor
except ImportError:
    from app.core.spatial import haversine_km, latlng_to_h3
    from ml_models.adapter import BaseLocationPredictor
    from ml_models.features_v3 import FEATURE_NAMES, V3FeatureExtractor


class LocationGRU(nn.Module):
    """PyTorch GRU sequence model matching gru_model.pt architecture."""
    def __init__(self, P: int = 600, seq_len: int = 10, pad_ids: Optional[Dict[str, int]] = None):
        super().__init__()
        if pad_ids is None:
            pad_ids = {"place": 600, "hour": 24, "dow": 7}
        self.pe = nn.Embedding(P + 1, 64, padding_idx=pad_ids["place"])
        self.he = nn.Embedding(25, 16, padding_idx=pad_ids["hour"])
        self.de = nn.Embedding(8, 8, padding_idx=pad_ids["dow"])
        self.gru = nn.GRU(input_size=88, hidden_size=128, batch_first=True)
        self.fc = nn.Linear(128, P)

    def forward(self, places: torch.Tensor, hours: torch.Tensor, dows: torch.Tensor) -> torch.Tensor:
        p_emb = self.pe(places)
        h_emb = self.he(hours)
        d_emb = self.de(dows)
        x = torch.cat([p_emb, h_emb, d_emb], dim=-1)
        out, _ = self.gru(x)
        last_step = out[:, -1, :]
        return self.fc(last_step)


class EnsembleLocationPredictor(BaseLocationPredictor):
    """
    Model Version: v3.0 / Production 3-Way Ensemble
    Ensemble weights:
      - 20% XGBoost GBDT (22 spatial-temporal & user-aggregate features)
      - 20% PyTorch GRU (10-step sequence embedding over places, hours, dows)
      - 60% Personalized Markov-User Blend (0.4 user personal prior + 0.6 1st-order sequential transition)
    """
    model_name: str = "ensemble_3way"
    model_version: str = "v3.0"
    is_stub: bool = False

    _instance: Optional["EnsembleLocationPredictor"] = None
    _lock = threading.Lock()

    def __new__(cls, *args, **kwargs):
        """Thread-safe singleton pattern: artifacts are loaded strictly once into RAM."""
        with cls._lock:
            if cls._instance is None:
                cls._instance = super(EnsembleLocationPredictor, cls).__new__(cls)
                cls._instance._initialized = False
            return cls._instance

    def __init__(self, artifact_dir: Optional[str] = None):
        if getattr(self, "_initialized", False):
            return

        if artifact_dir is None:
            artifact_dir = os.path.join(
                os.path.dirname(__file__), "artifacts", "v3_ensemble"
            )
        self.artifact_dir = os.path.abspath(artifact_dir)
        self._load_artifacts()
        self._initialized = True

    def _load_artifacts(self):
        """Loads all artifacts once into memory."""
        # 1. place_index.json
        idx_path = os.path.join(self.artifact_dir, "place_index.json")
        with open(idx_path, "r", encoding="utf-8") as f:
            self.index_meta = json.load(f)

        self.place_to_idx: Dict[str, int] = self.index_meta["place_to_idx"]
        self.user_to_idx: Dict[str, int] = self.index_meta["user_to_idx"]
        self.features_list: List[str] = self.index_meta.get("features", FEATURE_NAMES)
        self.seq_len: int = self.index_meta.get("seq_len", 10)
        self.n_places: int = self.index_meta.get("n_places", 600)
        self.ensemble_weights: List[float] = self.index_meta.get(
            "ensemble", {}
        ).get("weights", [0.2, 0.2, 0.6])
        self.markov_user_blend_weight: float = float(
            self.index_meta.get("markov_user_blend_weight", 0.4)
        )

        # 2. places_meta.csv
        meta_csv = os.path.join(self.artifact_dir, "places_meta.csv")
        self.places_by_idx: Dict[int, Dict[str, Any]] = {}
        self.places_by_venue: Dict[str, Dict[str, Any]] = {}
        with open(meta_csv, "r", encoding="utf-8") as f:
            reader = csv.DictReader(f)
            for row in reader:
                idx = int(row["place"])
                venue_id = str(row["venueId"])
                info = {
                    "place_idx": idx,
                    "venueId": venue_id,
                    "name": venue_id,  # Will be enriched by DB if available
                    "lat": float(row["lat"]),
                    "lon": float(row["lon"]),
                    "category": str(row["category"]),
                    "city": str(row["city"]),
                    "train_visits": int(row.get("train_visits", 0)),
                }
                self.places_by_idx[idx] = info
                self.places_by_venue[venue_id] = info

        # Popularity fallback ranked descending globally and per-city (NYC vs Tokyo)
        self.popular_places_ranked = sorted(
            self.places_by_idx.values(),
            key=lambda x: x["train_visits"],
            reverse=True,
        )
        self.popular_places_by_city: Dict[str, List[Dict[str, Any]]] = {
            "NYC": sorted(
                [p for p in self.places_by_idx.values() if p["city"] == "NYC"],
                key=lambda x: x["train_visits"],
                reverse=True,
            ),
            "TKY": sorted(
                [p for p in self.places_by_idx.values() if p["city"] == "TKY"],
                key=lambda x: x["train_visits"],
                reverse=True,
            ),
        }

        # 3. markov_user_tables.npz
        npz_path = os.path.join(self.artifact_dir, "markov_user_tables.npz")
        npz = np.load(npz_path)
        self.transition_matrix = npz["transition"]  # shape (600, 600)
        self.user_freq_matrix = npz["user_freq"]    # shape (2682, 600)
        self.global_pop_vector = npz["global_pop"]  # shape (600,)

        # 4. XGBoost Booster
        xgb_path = os.path.join(self.artifact_dir, "xgb_model.ubj")
        self.booster = xgb.Booster({"nthread": 1})
        self.booster.load_model(xgb_path)

        # 5. GRU PyTorch Model
        gru_path = os.path.join(self.artifact_dir, "gru_model.pt")
        gru_pkg = torch.load(gru_path, map_location="cpu")
        self.gru_model = LocationGRU(
            P=gru_pkg["P"],
            seq_len=gru_pkg["seq_len"],
            pad_ids=gru_pkg["pad_ids"],
        )
        self.gru_model.load_state_dict(gru_pkg["state_dict"])
        self.gru_model.eval()

        # 6. Feature extractor helper
        self.feature_extractor = V3FeatureExtractor(
            place_to_idx=self.place_to_idx,
            places_meta=self.places_by_idx,
        )

    def predict(
        self,
        context_features: Dict[str, Any],
        candidate_features: Dict[str, Dict[str, Any]],
        places_map: Dict[str, Any],
        top_k: int = 5,
        explain: bool = True,
    ) -> List[Dict[str, Any]]:
        """
        Executes real-time 3-way ensemble inference.
        If user or current place is out of NYC/Tokyo vocabulary, falls back smoothly
        to popular venues with cold_start=True.
        """
        user_id_raw = str(context_features.get("user_id", ""))
        user_city_prefix = context_features.get("city", "NYC")
        curr_place_id = str(context_features.get("current_place_id", ""))
        c_lat = float(context_features.get("current_lat", 40.75))
        c_lon = float(context_features.get("current_lon", -73.98))

        # Check coverage
        u_key = user_id_raw
        if not (u_key.startswith("NYC_") or u_key.startswith("TKY_")):
            u_key = f"{user_city_prefix}_{user_id_raw}"

        user_in_vocab = u_key in self.user_to_idx
        place_in_vocab = curr_place_id in self.place_to_idx
        is_cold_start = not (user_in_vocab and place_in_vocab)

        if is_cold_start:
            # Determine city hint (NYC vs Tokyo)
            detected_city = None
            if "NYC" in u_key or user_city_prefix == "NYC":
                detected_city = "NYC"
            elif "TKY" in u_key or user_city_prefix in ("TKY", "Tokyo"):
                detected_city = "TKY"
            elif 38.0 <= c_lat <= 43.0 and -77.0 <= c_lon <= -71.0:
                detected_city = "NYC"
            elif 33.0 <= c_lat <= 38.0 and 137.0 <= c_lon <= 143.0:
                detected_city = "TKY"

            return self._cold_start_fallback(
                c_lat=c_lat,
                c_lon=c_lon,
                top_k=top_k,
                places_map=places_map,
                reason="Outside model coverage (NYC/Tokyo 600 venues only)",
                city=detected_city,
            )

        u_idx = self.user_to_idx[u_key]
        p_idx = self.place_to_idx[curr_place_id]

        # 1. Feature extraction
        user_history = context_features.get("recent_history", [])
        current_chk = {
            "place_id": curr_place_id,
            "lat": c_lat,
            "lon": c_lon,
            "category": context_features.get("category") or context_features.get("current_category", "Unknown"),
            "timestamp": context_features.get("timestamp"),
            "tz_offset_minutes": context_features.get("tz_offset_minutes")
            or (-240 if "NYC" in u_key else 540 if "TKY" in u_key else None),
        }
        user_stats = context_features.get("user_stats")
        if user_stats is None and not is_cold_start:
            top_p = int(np.argmax(self.user_freq_matrix[u_idx]))
            top_s = float(np.max(self.user_freq_matrix[u_idx]))
            tot_v = int(context_features.get("user_total_visits", 0))
            if tot_v <= 0:
                tot_v = int(np.sum(self.user_freq_matrix[u_idx] > 0) * 5)
            uniq_p = int(context_features.get("user_unique_places", 0))
            if uniq_p <= 0:
                uniq_p = int(np.sum(self.user_freq_matrix[u_idx] > 0))
            user_stats = {
                "total_visits": tot_v,
                "unique_places": uniq_p,
                "top_place_idx": top_p,
                "top_place_share": top_s,
                "tz_offset_minutes": -240 if "NYC" in u_key else 540 if "TKY" in u_key else 0,
            }

        feat_vec, (gru_p, gru_h, gru_d) = self.feature_extractor.build_features(
            user_checkins=user_history,
            current_checkin=current_chk,
            user_stats=user_stats,
        )

        # 2. XGBoost Inference
        dmat = xgb.DMatrix(feat_vec.reshape(1, -1), feature_names=self.features_list)
        p_xgb = self.booster.predict(dmat)[0]  # shape (600,)

        # 3. GRU Inference
        with torch.no_grad():
            t_p = torch.from_numpy(gru_p).unsqueeze(0)
            t_h = torch.from_numpy(gru_h).unsqueeze(0)
            t_d = torch.from_numpy(gru_d).unsqueeze(0)
            gru_logits = self.gru_model(t_p, t_h, t_d)
            p_gru = torch.softmax(gru_logits, dim=-1).squeeze(0).numpy()

        # 4. Markov + User Personal Prior (w_blend = 0.4 user prior + 0.6 sequential transition)
        w_blend = self.markov_user_blend_weight
        p_trans = self.transition_matrix[p_idx]
        p_user = self.user_freq_matrix[u_idx]
        p_markov_user = (1.0 - w_blend) * p_trans + w_blend * p_user

        # 5. Ensemble Combination: weights [0.2, 0.2, 0.6]
        w_xgb, w_gru, w_mu = self.ensemble_weights
        ensemble_probs = (w_xgb * p_xgb) + (w_gru * p_gru) + (w_mu * p_markov_user)

        # Suppress immediate repeat if explicitly requested
        if context_features.get("suppress_repeat", False) and len(ensemble_probs) > 1:
            ensemble_probs[p_idx] *= 0.1

        prob_sum = ensemble_probs.sum()
        if prob_sum > 0:
            ensemble_probs /= prob_sum

        # 6. Slice Top-K
        top_indices = np.argsort(ensemble_probs)[::-1][:top_k]

        # 7. Compute Explanations if requested
        top1_idx = int(top_indices[0])
        explanations_cache = []
        if explain:
            explanations_cache = self._compute_explanations(dmat, top1_idx, feat_vec)

        results = []
        for rank, c_idx in enumerate(top_indices):
            p_info = self.places_by_idx.get(int(c_idx), {})
            venue_id = p_info.get("venueId", "")
            dist_km = haversine_km(c_lat, c_lon, p_info.get("lat", c_lat), p_info.get("lon", c_lon))

            # Enrich name from places_map if provided
            orm_place = places_map.get(venue_id) or places_map.get(str(c_idx))
            name = orm_place.name if orm_place and hasattr(orm_place, "name") else f"{p_info.get('category', 'Venue')} ({p_info.get('city', 'NYC')})"

            p_lat = float(p_info.get("lat", c_lat))
            p_lon = float(p_info.get("lon", c_lon))
            results.append({
                "place_id": venue_id,
                "place_index": int(c_idx),
                "name": name,
                "category": p_info.get("category", "Unknown"),
                "city": p_info.get("city", "NYC"),
                "lat": p_lat,
                "lon": p_lon,
                "h3_cell": latlng_to_h3(p_lat, p_lon, res=8),
                "prob": float(round(ensemble_probs[c_idx], 4)),
                "distance_km": float(round(dist_km, 3)),
                "is_cold_start": False,
                "explanations": explanations_cache if rank == 0 else explanations_cache[:4],
            })

        return results

    def _compute_explanations(self, dmat: xgb.DMatrix, class_idx: int, feat_vec: np.ndarray) -> List[Dict[str, Any]]:
        """Extracts top 8 native XGBoost pred_contribs SHAP values for the top-1 predicted class."""
        try:
            contribs = self.booster.predict(dmat, pred_contribs=True)  # (1, 600, 23)
            class_contribs = contribs[0, class_idx, :22]
            sorted_indices = np.argsort(np.abs(class_contribs))[::-1][:8]

            readable_labels = {
                "place": "Sequential venue transition affinity",
                "lat": "Spatial cluster proximity (latitude)",
                "lon": "Spatial cluster proximity (longitude)",
                "cat": "Venue category lifestyle alignment",
                "hour": "Time-of-day compatibility",
                "hour_sin": "Circadian rhythm alignment (sin)",
                "hour_cos": "Circadian rhythm alignment (cos)",
                "dow": "Day-of-week commute affinity",
                "is_weekend": "Weekend leisure preference",
                "month": "Seasonal pattern alignment",
                "time_bucket": "Temporal window matching",
                "prev_place_1": "Immediate previous destination sequence",
                "prev_place_2": "Two-step trajectory pattern",
                "prev_place_3": "Three-step trajectory pattern",
                "time_since_last": "Elapsed dwell duration",
                "dist_from_prev": "Proximity to previous venue",
                "speed_est": "Transit mobility velocity",
                "visits_last_24h": "Daily routine frequency",
                "user_total_visits": "User historical engagement depth",
                "user_unique_places": "Exploration vs exploitation balance",
                "user_top_place": "Personal anchor venue affinity",
                "user_top_place_share": "Personal routine concentration",
            }

            explanations = []
            for idx in sorted_indices:
                fname = self.features_list[idx]
                val = float(feat_vec[idx])
                impact = float(round(class_contribs[idx], 4))
                explanations.append({
                    "feature": fname,
                    "value": round(val, 2) if isinstance(val, float) else val,
                    "impact": impact,
                    "label": readable_labels.get(fname, fname),
                })
            return explanations
        except Exception:
            return []

    def _cold_start_fallback(
        self,
        c_lat: float,
        c_lon: float,
        top_k: int,
        places_map: Dict[str, Any],
        reason: str,
        city: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        """Graceful popular fallback when active user or current place is out of model vocabulary."""
        # Detect city if not specified
        target_city = city
        if not target_city:
            if 38.0 <= c_lat <= 43.0 and -77.0 <= c_lon <= -71.0:
                target_city = "NYC"
            elif 33.0 <= c_lat <= 38.0 and 137.0 <= c_lon <= 143.0:
                target_city = "TKY"
            elif "Tokyo" in reason:
                target_city = "TKY"
            elif "NYC" in reason or "New York" in reason:
                target_city = "NYC"

        if target_city in self.popular_places_by_city:
            candidates = self.popular_places_by_city[target_city][:top_k]
            city_label = target_city
        else:
            candidates = self.popular_places_ranked[:top_k]
            city_label = "global"

        results = []
        total_visits = sum(c["train_visits"] for c in candidates) or 1.0

        for c in candidates:
            venue_id = c["venueId"]
            prob = round(c["train_visits"] / total_visits, 4)
            dist_km = haversine_km(c_lat, c_lon, c["lat"], c["lon"])
            orm_p = places_map.get(venue_id)
            name = orm_p.name if orm_p and hasattr(orm_p, "name") else f"{c['category']} ({c['city']})"

            results.append({
                "place_id": venue_id,
                "place_index": c["place_idx"],
                "name": name,
                "category": c["category"],
                "city": c["city"],
                "lat": c["lat"],
                "lon": c["lon"],
                "h3_cell": latlng_to_h3(c["lat"], c["lon"], res=8),
                "prob": prob,
                "distance_km": round(dist_km, 3),
                "is_cold_start": True,
                "fallback_reason": reason,
                "explanations": [
                    {
                        "feature": "city_popularity" if city_label != "global" else "global_popularity",
                        "value": c["train_visits"],
                        "impact": 0.85,
                        "label": f"High {city_label} popularity ({c['train_visits']} visits in training)",
                    },
                    {
                        "feature": "coverage_fallback",
                        "value": "Fallback",
                        "impact": 0.50,
                        "label": reason,
                    },
                ],
            })
        return results
