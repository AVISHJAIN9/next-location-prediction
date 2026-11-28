import json
import math
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
import holidays
from sqlalchemy.orm import Session

try:
    from backend.app.core.spatial import haversine_km, latlng_to_h3
    from backend.app.models.checkin import CheckIn
    from backend.app.models.feature_store import FeatureStore
    from backend.app.models.place import Place
    from backend.app.services.weather import get_current_weather
except ImportError:
    from app.core.spatial import haversine_km, latlng_to_h3
    from app.models.checkin import CheckIn
    from app.models.feature_store import FeatureStore
    from app.models.place import Place
    from app.services.weather import get_current_weather

# Karnataka, India holiday calendar
IN_KA_HOLIDAYS = holidays.country_holidays("IN", subdiv="KA")


@dataclass
class PlaceInfo:
    """Lightweight decoupled in-memory representation of Place metadata."""
    place_id: str
    name: str
    category: str
    lat: float
    lon: float
    h3_cell: str
    popularity_count: int = 0
    unique_users_count: int = 0
    poi_density_500m: int = 0
    nearest_transit_dist: float = 0.0

    @classmethod
    def from_orm(cls, p: Place) -> "PlaceInfo":
        return cls(
            place_id=p.place_id,
            name=p.name,
            category=p.category,
            lat=p.lat,
            lon=p.lon,
            h3_cell=p.h3_cell,
            popularity_count=p.popularity_count or 0,
            unique_users_count=p.unique_users_count or 0,
            poi_density_500m=p.poi_density_500m or 0,
            nearest_transit_dist=p.nearest_transit_dist or 0.0,
        )


@dataclass
class FeatureBuilderResult:
    """Encapsulates computed 37 ML features for contextual next-location prediction."""
    is_cold_start: bool
    context_features: Dict[str, Any]
    candidate_features: Dict[str, Dict[str, Any]]
    current_place: Optional[Any] = None
    full_feature_count: int = 37
    weather_source: str = "offline_default"
    recent_history: List[Dict[str, Any]] = field(default_factory=list)
    current_timestamp: Optional[datetime] = None

    def get_feature_vector(self, place_id: str) -> Dict[str, Any]:
        """Returns the full 37-feature dictionary for a specific candidate place."""
        vec = dict(self.context_features)
        c_feats = self.candidate_features.get(place_id, {
            "transition_count": 0,
            "transition_prob": 0.0,
            "global_transition_prob": 0.0,
            "place_hour_prob": 0.0,
            "place_dow_prob": 0.0,
            "place_popularity": 0,
            "place_unique_users": 0,
        })
        vec.update(c_feats)
        return vec


def get_time_bucket(hour: int) -> str:
    """Categorizes an hour (0-23) into human mobility time buckets."""
    if 5 <= hour <= 11:
        return "Morning"
    elif 12 <= hour <= 16:
        return "Afternoon"
    elif 17 <= hour <= 20:
        return "Evening"
    return "Night"


class FeatureBuilder:
    """
    Extracts and normalizes all 37 spatio-temporal, user-mobility,
    transition, and environmental features for real-time inference.
    """

    _cached_global_trans: Optional[Dict[str, Any]] = None
    _cached_place_hour_probs: Optional[Dict[str, Dict[str, float]]] = None
    _cached_place_dow_probs: Optional[Dict[str, Dict[str, float]]] = None
    _cached_place_stats: Optional[Dict[str, Dict[str, Any]]] = None
    _cached_user_profiles: Dict[str, Dict[str, Any]] = {}
    _cached_user_transitions: Dict[str, Dict[str, Any]] = {}
    _cached_places_info: Optional[List[PlaceInfo]] = None
    _cached_places_map: Optional[Dict[str, PlaceInfo]] = None

    @classmethod
    def get_candidate_places(cls, db: Session) -> tuple[List[PlaceInfo], Dict[str, PlaceInfo]]:
        if cls._cached_places_info is None or cls._cached_places_map is None:
            orm_places = db.query(Place).all()
            places_info = [PlaceInfo.from_orm(p) for p in orm_places]
            cls._cached_places_info = places_info
            cls._cached_places_map = {p.place_id: p for p in places_info}
        return cls._cached_places_info, cls._cached_places_map

    @classmethod
    def clear_cache(cls) -> None:
        """Invalidates in-memory static caches when data is retrained."""
        cls._cached_global_trans = None
        cls._cached_place_hour_probs = None
        cls._cached_place_dow_probs = None
        cls._cached_place_stats = None
        cls._cached_user_profiles.clear()
        cls._cached_user_transitions.clear()
        cls._cached_places_info = None
        cls._cached_places_map = None

    @classmethod
    def build_features(
        cls,
        db: Session,
        user_id: int,
        reference_time: Optional[datetime] = None,
        as_of: Optional[datetime] = None,
        current_lat: Optional[float] = None,
        current_lon: Optional[float] = None,
        candidate_places: Optional[List[Any]] = None,
    ) -> FeatureBuilderResult:
        if as_of is not None:
            ref_time = as_of
            if hasattr(ref_time, "tzinfo") and ref_time.tzinfo is not None:
                ref_time = ref_time.astimezone(timezone.utc).replace(tzinfo=None)
            # When evaluating historical accuracy as_of target checkin time,
            # observed history is strictly prior to as_of
            recent_checkins = (
                db.query(CheckIn)
                .filter(CheckIn.user_id == user_id, CheckIn.timestamp < ref_time)
                .order_by(CheckIn.timestamp.desc())
                .limit(10)
                .all()
            )
        else:
            ref_time = reference_time or datetime.now(timezone.utc)
            if hasattr(ref_time, "tzinfo") and ref_time.tzinfo is not None:
                ref_time = ref_time.astimezone(timezone.utc).replace(tzinfo=None)
            # 1. Fetch recent check-ins for the user (ordered DESC)
            recent_checkins = (
                db.query(CheckIn)
                .filter(CheckIn.user_id == user_id, CheckIn.timestamp <= ref_time)
                .order_by(CheckIn.timestamp.desc())
                .limit(10)
                .all()
            )

        is_cold_start = len(recent_checkins) == 0

        # Load candidate places
        if candidate_places is None:
            candidate_places, places_map = cls.get_candidate_places(db)
        else:
            places_map = {p.place_id: p for p in candidate_places}

        # 2. Determine Current Place & Coordinates
        current_place: Optional[Place] = None
        if not is_cold_start:
            latest_chk = recent_checkins[0]
            current_place = places_map.get(latest_chk.place_id)
            c_lat = current_lat if current_lat is not None else latest_chk.lat
            c_lon = current_lon if current_lon is not None else latest_chk.lon
            c_place_id = latest_chk.place_id
            c_category = current_place.category if current_place else "Unknown"
        else:
            # Fallback for cold start
            if current_lat is not None and current_lon is not None:
                c_lat, c_lon = current_lat, current_lon
                # Find nearest venue
                nearest_p = min(
                    candidate_places,
                    key=lambda p: haversine_km(c_lat, c_lon, p.lat, p.lon),
                ) if candidate_places else None
                current_place = nearest_p
                c_place_id = nearest_p.place_id if nearest_p else "plc_unknown"
                c_category = nearest_p.category if nearest_p else "Unknown"
            else:
                # Default to first candidate venue in database
                if candidate_places:
                    default_p = candidate_places[0]
                    c_lat, c_lon = default_p.lat, default_p.lon
                    c_place_id = default_p.place_id
                    current_place = default_p
                    c_category = default_p.category
                else:
                    c_lat, c_lon = 40.7580, -73.9855
                    c_place_id = "plc_unknown"
                    current_place = None
                    c_category = "Unknown"

        c_h3 = latlng_to_h3(c_lat, c_lon, res=8)

        # A. Temporal Features (8)
        hour = ref_time.hour
        dow = ref_time.weekday()
        is_wknd = 1 if dow >= 5 else 0
        month = ref_time.month
        is_hol = 1 if ref_time.date() in IN_KA_HOLIDAYS else 0
        time_bkt = get_time_bucket(hour)
        hour_sin = round(math.sin(2.0 * math.pi * hour / 24.0), 4)
        hour_cos = round(math.cos(2.0 * math.pi * hour / 24.0), 4)

        # B. Current Location Features (5)
        # c_place_id, c_lat, c_lon, c_category, c_h3

        # C. Recent History Features (7)
        prev_place_1 = recent_checkins[1].place_id if len(recent_checkins) > 1 else "None"
        prev_place_2 = recent_checkins[2].place_id if len(recent_checkins) > 2 else "None"
        prev_place_3 = recent_checkins[3].place_id if len(recent_checkins) > 3 else "None"

        if not is_cold_start:
            last_chk = recent_checkins[0]
            time_since_last_visit = round(
                max(0.0, (ref_time - last_chk.timestamp).total_seconds() / 60.0), 2
            )
            dist_from_prev = haversine_km(c_lat, c_lon, last_chk.lat, last_chk.lon)
            if time_since_last_visit > 0.5:
                speed_estimate = min(120.0, round(dist_from_prev / (time_since_last_visit / 60.0), 2))
            else:
                speed_estimate = 0.0

            # Visits in last 24h
            cutoff_24h = ref_time - timedelta(hours=24)
            visits_last_24h = sum(1 for c in recent_checkins if c.timestamp >= cutoff_24h)
        else:
            time_since_last_visit = 0.0
            dist_from_prev = 0.0
            speed_estimate = 0.0
            visits_last_24h = 0

        # D. User Profile Features (6, from feature_store with fallback)
        str_uid = str(user_id)
        if str_uid not in cls._cached_user_profiles:
            profile_row = (
                db.query(FeatureStore)
                .filter(
                    FeatureStore.entity_type == "user_profile",
                    FeatureStore.entity_key == str_uid,
                )
                .first()
            )
            cls._cached_user_profiles[str_uid] = json.loads(profile_row.payload_json) if profile_row else {}

        p_data = cls._cached_user_profiles[str_uid]
        if p_data:
            user_total_visits = p_data.get("total_visits", 0)
            user_unique_places = p_data.get("unique_places", 0)
            user_top_place = p_data.get("top_place", "None")
            user_top_place_share = p_data.get("top_place_share", 0.0)
            user_radius_of_gyration = p_data.get("radius_of_gyration", 0.0)
            home_lat = p_data.get("inferred_home_lat", c_lat)
            home_lon = p_data.get("inferred_home_lon", c_lon)
            user_home_dist = haversine_km(c_lat, c_lon, home_lat, home_lon)
        else:
            user_total_visits = len(recent_checkins)
            user_unique_places = len(set(c.place_id for c in recent_checkins)) if recent_checkins else 0
            user_top_place = recent_checkins[0].place_id if recent_checkins else "None"
            user_top_place_share = 0.0
            user_radius_of_gyration = 0.0
            user_home_dist = 0.0

        # G. Environmental Context Features (4)
        if not is_cold_start:
            default_temp = recent_checkins[0].temperature if recent_checkins[0].temperature is not None else 26.0
            default_rain = recent_checkins[0].is_raining
        else:
            default_temp = 26.0
            default_rain = False

        # Live Open-Meteo context weather (cached via TTLCache & offline-safe)
        temperature, is_raining, weather_source = get_current_weather(
            lat=c_lat,
            lon=c_lon,
            fallback_temp=default_temp,
            fallback_raining=default_rain,
        )

        poi_density = current_place.poi_density_500m if current_place else 0
        transit_dist = current_place.nearest_transit_dist if current_place else 0.0

        # Assemble the 30 context features
        context_features = {
            # A. Temporal (8)
            "hour_of_day": hour,
            "hour_sin": hour_sin,
            "hour_cos": hour_cos,
            "day_of_week": dow,
            "is_weekend": is_wknd,
            "month": month,
            "is_holiday": is_hol,
            "time_bucket": time_bkt,
            # B. Current Location (5)
            "current_place_id": c_place_id,
            "current_lat": round(c_lat, 6),
            "current_lon": round(c_lon, 6),
            "current_category": c_category,
            "current_h3_cell": c_h3,
            # C. Recent History (7)
            "prev_place_1": prev_place_1,
            "prev_place_2": prev_place_2,
            "prev_place_3": prev_place_3,
            "time_since_last_visit": time_since_last_visit,
            "dist_from_prev": dist_from_prev,
            "speed_estimate": speed_estimate,
            "visits_last_24h": visits_last_24h,
            # D. User Profile (6)
            "user_total_visits": user_total_visits,
            "user_unique_places": user_unique_places,
            "user_top_place": user_top_place,
            "user_top_place_share": user_top_place_share,
            "user_radius_of_gyration": user_radius_of_gyration,
            "user_home_dist": user_home_dist,
            # G. Context (4)
            "temperature": temperature,
            "is_raining": is_raining,
            "poi_density_500m": poi_density,
            "nearest_transit_dist": transit_dist,
        }

        recent_history_seq = [
            {
                "place_id": c.place_id,
                "lat": c.lat,
                "lon": c.lon,
                "timestamp": c.timestamp,
                "category": places_map.get(c.place_id).category if places_map.get(c.place_id) else "Unknown",
            }
            for c in reversed(recent_checkins[1:])
        ]
        current_ts = recent_checkins[0].timestamp if recent_checkins else ref_time

        # 3. Load Transition and Place Store entries for Candidate Places
        # E. Transitions (5) & F. Place Popularity (2)
        if str_uid not in cls._cached_user_transitions:
            u_trans_row = (
                db.query(FeatureStore)
                .filter(
                    FeatureStore.entity_type == "user_transition",
                    FeatureStore.entity_key == str_uid,
                )
                .first()
            )
            cls._cached_user_transitions[str_uid] = json.loads(u_trans_row.payload_json) if u_trans_row else {}

        user_trans_data = cls._cached_user_transitions[str_uid]
        u_probs = user_trans_data.get("probabilities", {}).get(c_place_id, {})
        u_counts = user_trans_data.get("counts", {}).get(c_place_id, {})

        if cls._cached_global_trans is None:
            g_trans_row = (
                db.query(FeatureStore)
                .filter(
                    FeatureStore.entity_type == "global_transition",
                    FeatureStore.entity_key == "global",
                )
                .first()
            )
            cls._cached_global_trans = json.loads(g_trans_row.payload_json) if g_trans_row else {}
        global_trans_data = cls._cached_global_trans
        g_probs = global_trans_data.get("probabilities", {}).get(c_place_id, {})

        # Bulk fetch or retrieve cached place_hour, place_dow, and place_stats
        if cls._cached_place_stats is None:
            place_ids = [p.place_id for p in candidate_places]
            store_rows = (
                db.query(FeatureStore)
                .filter(
                    FeatureStore.entity_key.in_(place_ids),
                    FeatureStore.entity_type.in_(["place_hour", "place_dow", "place_stats"]),
                )
                .all()
            )

            cached_h: Dict[str, Dict[str, float]] = {}
            cached_d: Dict[str, Dict[str, float]] = {}
            cached_s: Dict[str, Dict[str, int]] = {}

            for row in store_rows:
                try:
                    p_payload = json.loads(row.payload_json)
                    if row.entity_type == "place_hour":
                        cached_h[row.entity_key] = p_payload.get("probabilities", {})
                    elif row.entity_type == "place_dow":
                        cached_d[row.entity_key] = p_payload.get("probabilities", {})
                    elif row.entity_type == "place_stats":
                        cached_s[row.entity_key] = p_payload
                except Exception:
                    continue

            cls._cached_place_hour_probs = cached_h
            cls._cached_place_dow_probs = cached_d
            cls._cached_place_stats = cached_s

        str_hour = str(hour)
        str_dow = str(dow)
        place_hour_probs: Dict[str, float] = {
            pid: probs.get(str_hour, 0.0)
            for pid, probs in (cls._cached_place_hour_probs or {}).items()
        }
        place_dow_probs: Dict[str, float] = {
            pid: probs.get(str_dow, 0.0)
            for pid, probs in (cls._cached_place_dow_probs or {}).items()
        }
        place_stats_cache = cls._cached_place_stats or {}

        candidate_features: Dict[str, Dict[str, Any]] = {}
        for p in candidate_places:
            pid = p.place_id
            t_cnt = u_counts.get(pid, 0)
            t_prob = u_probs.get(pid, 0.0)
            g_prob = g_probs.get(pid, 0.0)
            h_prob = place_hour_probs.get(pid, 0.0)
            d_prob = place_dow_probs.get(pid, 0.0)

            stats = place_stats_cache.get(pid, {})
            pop = stats.get("popularity_count", p.popularity_count)
            u_users = stats.get("unique_users_count", p.unique_users_count)

            candidate_features[pid] = {
                # E. Transition & Temporal-Place Stats (5)
                "transition_count": t_cnt,
                "transition_prob": t_prob,
                "global_transition_prob": g_prob,
                "place_hour_prob": h_prob,
                "place_dow_prob": d_prob,
                # F. Place Popularity (2)
                "place_popularity": pop,
                "place_unique_users": u_users,
            }

        return FeatureBuilderResult(
            is_cold_start=is_cold_start,
            context_features=context_features,
            candidate_features=candidate_features,
            current_place=current_place,
            full_feature_count=37,
            weather_source=weather_source,
            recent_history=recent_history_seq,
            current_timestamp=current_ts,
        )
