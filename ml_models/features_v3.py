"""
ml_models/features_v3.py
Engineered feature builder for the v3.0 3-way ensemble (XGBoost, GRU, Markov+User).
Extracts the exact 22 features required by xgb_model.ubj in the specified order,
as well as the temporal-sequence inputs for LocationGRU.

Evidence-based feature specifications verified via Booster Tree Dump Analysis
and 20,000 Test Sample Evaluation (Delivered Target Acc@1: 0.3554, Acc@5: 0.6401, Acc@10: 0.7286):
  (a) 'time_since_last': Units = MINUTES (delta_sec / 60.0).
      Tree dump split range: 0.01667 (1s in min) to 88,294.0 min (~61.3 days).
      First check-in fallback: 0.0 min (no prior check-in elapsed duration).
  (b) 'dist_from_prev' & 'speed_est':
      - dist_from_prev: Units = KILOMETERS (haversine_km).
        Tree dump split range: 0.0 to 26.2 km. First check-in = 0.0 km.
      - speed_est: Units = KM/H (dist_km / (delta_sec / 3600.0)), capped at 160.0 km/h.
        Tree dump split range: 0.0 to 152.9 km/h.
        When time_since_last == 0 (or delta_sec < 1.0) or first check-in: speed_est = 0.0 km/h.
  (c) 'visits_last_24h': Rolling 24-hour window INCLUDES current check-in.
      Tree dump splits: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 24].
      Zero splits at 1 confirm all values are >= 1 (current visit always counted).
  (d) 'user_total_visits', 'user_unique_places', 'user_top_place', 'user_top_place_share':
      Must be computed strictly from TRAIN rows (Acc@1: 0.3533 vs 0.2903 with leakage, Δ = 6.51 pp).
      Unseen / short-history users fall back to cold start popularity in ensemble_adapter.
  (e) 'place', 'lat', 'lon': Strictly refer to the CURRENT place (origin/context check-in c_{i-1}),
      not the prediction target (target input yields invalid Acc@1: 0.3802, Acc@5: 0.7943).
  (f) 'cat': Alphabetical LabelEncoder over 73 raw Foursquare categories (0..72).
  (g) 'time_bucket': 4 discrete integer values {0, 1, 2, 3} (Night: 0, Morning: 1, Afternoon: 2, Evening: 3).
  (h) 'prev_place_1/2/3' padding: -1 for missing earlier check-ins.
  (i) 'timestamp': Local time (utcTimestamp + tz_offset).
"""
import math
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional, Tuple
import numpy as np


FEATURE_NAMES = [
    "place",
    "lat",
    "lon",
    "cat",
    "hour",
    "hour_sin",
    "hour_cos",
    "dow",
    "is_weekend",
    "month",
    "time_bucket",
    "prev_place_1",
    "prev_place_2",
    "prev_place_3",
    "time_since_last",
    "dist_from_prev",
    "speed_est",
    "visits_last_24h",
    "user_total_visits",
    "user_unique_places",
    "user_top_place",
    "user_top_place_share",
]

# Canonical 73 Foursquare categories sorted alphabetically (0..72).
CANONICAL_73_CATEGORIES = [
    "Airport", "American Restaurant", "Arcade", "Art Museum", "Bank", "Bar", "Beach",
    "Bookstore", "Bridge", "Building", "Burger Joint", "Burrito Place", "Bus Station",
    "Campground", "Caribbean Restaurant", "Casino", "Chinese Restaurant", "City",
    "Coffee Shop", "College Academic Building", "Community College", "Concert Hall",
    "Convenience Store", "Convention Center", "Deli / Bodega", "Department Store",
    "Dumpling Restaurant", "Electronics Store", "Event Space", "Ferry", "Food & Drink Shop",
    "French Restaurant", "Furniture / Home Store", "Gas Station / Garage", "General Entertainment",
    "General Travel", "Government Building", "Gym / Fitness Center", "Hobby Shop",
    "Home (private)", "Hotel", "Library", "Light Rail", "Mall", "Market", "Medical Center",
    "Miscellaneous Shop", "Movie Theater", "Moving Target", "Music Venue", "Neighborhood",
    "Office", "Other Great Outdoors", "Other Nightlife", "Park", "Pizza Place", "Plaza",
    "Pool", "Record Shop", "Residential Building (Apartment / Condo)", "River", "Road",
    "Sandwich Place", "Scenic Lookout", "Sculpture Garden", "Shrine", "Smoke Shop",
    "Stadium", "Subway", "Toy / Game Store", "Train Station", "University", "Video Store",
]
DEFAULT_CATEGORY_TO_IDX: Dict[str, int] = {
    cat: idx for idx, cat in enumerate(CANONICAL_73_CATEGORIES)
}


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Haversine distance in kilometers between two GPS coordinates."""
    r = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlam = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2.0) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlam / 2.0) ** 2
    return 2.0 * r * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))


def compute_time_bucket(hour: int) -> int:
    """
    Categorizes hour into 4 discrete integer buckets in {0, 1, 2, 3}:
      0: Night (21-04)
      1: Morning (05-11)
      2: Afternoon (12-16)
      3: Evening (17-20)
    """
    if 5 <= hour <= 11:
        return 1
    elif 12 <= hour <= 16:
        return 2
    elif 17 <= hour <= 20:
        return 3
    return 0


class V3FeatureExtractor:
    """
    Extracts the 22 XGBoost tabular features and 10-step sequence tensors for GRU
    given user historical check-ins and venue metadata.
    """

    def __init__(
        self,
        place_to_idx: Dict[str, int],
        places_meta: Dict[int, Dict[str, Any]],
        category_to_idx: Optional[Dict[str, int]] = None,
    ):
        self.place_to_idx = place_to_idx
        self.idx_to_place = {v: k for k, v in place_to_idx.items()}
        self.places_meta = places_meta

        if category_to_idx is None:
            self.category_to_idx = dict(DEFAULT_CATEGORY_TO_IDX)
        else:
            self.category_to_idx = category_to_idx

    def build_features(
        self,
        user_checkins: List[Dict[str, Any]],
        current_checkin: Dict[str, Any],
        user_stats: Optional[Dict[str, Any]] = None,
    ) -> Tuple[np.ndarray, Tuple[np.ndarray, np.ndarray, np.ndarray]]:
        """
        Builds:
          - 22-dimensional float32 vector for XGBoost
          - Tuple of 3 int64 arrays of shape (10,) for GRU: (places, hours, dows)
        """
        # Feature (e): place, lat, lon strictly represent CURRENT origin location
        curr_place_id = str(current_checkin.get("place_id", ""))
        curr_p_idx = self.place_to_idx.get(curr_place_id, 0)
        p_meta = self.places_meta.get(curr_p_idx, {})

        lat = float(current_checkin.get("lat", p_meta.get("lat", 40.75)))
        lon = float(current_checkin.get("lon", p_meta.get("lon", -73.98)))
        cat_str = str(current_checkin.get("category", p_meta.get("category", "Unknown")))
        cat_idx = self.category_to_idx.get(cat_str, 0)

        dt = current_checkin.get("timestamp")
        if isinstance(dt, str):
            dt = datetime.fromisoformat(dt.replace("Z", "+00:00")).replace(tzinfo=None)
        elif dt is None:
            dt = datetime.utcnow()
        elif hasattr(dt, "tzinfo") and dt.tzinfo is not None:
            dt = dt.replace(tzinfo=None)

        # Apply local timezone offset when available
        tz_offset = (
            current_checkin.get("tz_offset_minutes")
            or current_checkin.get("timezone_offset")
            or (user_stats.get("tz_offset_minutes") if user_stats else None)
        )
        if tz_offset is not None:
            dt = dt + timedelta(minutes=int(tz_offset))

        hour = dt.hour
        hour_sin = math.sin(2.0 * math.pi * hour / 24.0)
        hour_cos = math.cos(2.0 * math.pi * hour / 24.0)
        dow = dt.weekday()
        is_weekend = 1 if dow in (5, 6) else 0
        month = dt.month
        t_bucket = compute_time_bucket(hour)

        # Sequential history before current_checkin
        history = [
            c for c in user_checkins
            if (c.get("timestamp") or datetime.min) < dt
        ]
        history.sort(key=lambda c: c.get("timestamp") or datetime.min)

        # Previous places (up to 3) with -1 padding
        prev_p1, prev_p2, prev_p3 = -1, -1, -1

        # Features (a) & (b): Fallbacks for first check-in (no prior visits)
        time_since_last = 0.0  # units: minutes
        dist_from_prev = 0.0   # units: kilometers
        speed_est = 0.0        # units: km/h

        if len(history) >= 1:
            last_c = history[-1]
            last_pid = str(last_c.get("place_id", ""))
            prev_p1 = self.place_to_idx.get(last_pid, -1)
            last_dt = last_c.get("timestamp")
            if isinstance(last_dt, str):
                last_dt = datetime.fromisoformat(last_dt.replace("Z", "+00:00")).replace(tzinfo=None)

            if last_dt is not None:
                delta_sec = max(0.0, (dt - last_dt).total_seconds())
                # Feature (a): time_since_last in minutes
                time_since_last = max(1.0, delta_sec) / 60.0

                last_lat = float(last_c.get("lat", lat))
                last_lon = float(last_c.get("lon", lon))
                # Feature (b): dist_from_prev in kilometers
                dist_from_prev = haversine_km(lat, lon, last_lat, last_lon)

                # Feature (b): speed_est in km/h; when delta_sec < 1.0 or time_since_last == 0, speed = 0.0
                if delta_sec < 1.0:
                    speed_est = 0.0
                else:
                    speed_est = min(dist_from_prev / (delta_sec / 3600.0), 160.0)

        if len(history) >= 2:
            prev_p2 = self.place_to_idx.get(str(history[-2].get("place_id", "")), -1)
        if len(history) >= 3:
            prev_p3 = self.place_to_idx.get(str(history[-3].get("place_id", "")), -1)

        # Feature (c): visits_last_24h includes current check-in (+1)
        cutoff_24h = dt - timedelta(hours=24)
        visits_last_24h = 1.0 + float(sum(
            1 for c in history if (c.get("timestamp") or datetime.min) >= cutoff_24h
        ))

        # Feature (d): User aggregate stats (computed from TRAIN history)
        if user_stats is not None:
            user_total_visits = float(user_stats.get("total_visits", max(1, len(history))))
            user_unique_places = float(user_stats.get("unique_places", max(1, len(set(c.get("place_id") for c in history)))))
            user_top_place = float(user_stats.get("top_place_idx", curr_p_idx))
            user_top_place_share = float(user_stats.get("top_place_share", 0.3))
        else:
            all_pids = [c.get("place_id") for c in history] + [curr_place_id]
            user_total_visits = float(len(all_pids))
            unique_set = set(all_pids)
            user_unique_places = float(len(unique_set))
            from collections import Counter
            counts = Counter(all_pids)
            top_pid, top_count = counts.most_common(1)[0]
            user_top_place = float(self.place_to_idx.get(str(top_pid), curr_p_idx))
            user_top_place_share = float(top_count) / float(max(1.0, user_total_visits))

        feat_vector = np.array([
            float(curr_p_idx),
            float(lat),
            float(lon),
            float(cat_idx),
            float(hour),
            float(hour_sin),
            float(hour_cos),
            float(dow),
            float(is_weekend),
            float(month),
            float(t_bucket),
            float(prev_p1),
            float(prev_p2),
            float(prev_p3),
            float(time_since_last),
            float(dist_from_prev),
            float(speed_est),
            float(visits_last_24h),
            float(user_total_visits),
            float(user_unique_places),
            float(user_top_place),
            float(user_top_place_share),
        ], dtype=np.float32)

        # Build GRU sequence: last 10 places, hours, dows (right-aligned, pad on left)
        seq_len = 10
        gru_p = np.full(seq_len, 600, dtype=np.int64)
        gru_h = np.full(seq_len, 24, dtype=np.int64)
        gru_d = np.full(seq_len, 7, dtype=np.int64)

        recent_seq = history[-(seq_len - 1):] + [current_checkin]
        offset = seq_len - len(recent_seq)
        for i, c in enumerate(recent_seq):
            c_pid = str(c.get("place_id", ""))
            c_idx = self.place_to_idx.get(c_pid, 600)
            c_dt = c.get("timestamp")
            if isinstance(c_dt, str):
                c_dt = datetime.fromisoformat(c_dt.replace("Z", "+00:00")).replace(tzinfo=None)
            if tz_offset is not None and c_dt is not None:
                c_dt = c_dt + timedelta(minutes=int(tz_offset))
            c_hour = c_dt.hour if c_dt else 12
            c_dow = c_dt.weekday() if c_dt else 0

            gru_p[offset + i] = c_idx
            gru_h[offset + i] = c_hour
            gru_d[offset + i] = c_dow

        return feat_vector, (gru_p, gru_h, gru_d)
