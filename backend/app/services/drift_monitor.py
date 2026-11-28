import math
import threading
from collections import Counter
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Set, Union
from sqlalchemy.orm import Session

try:
    from backend.app.core.spatial import haversine_km
    from backend.app.models.checkin import CheckIn
    from backend.app.models.place import Place
    from backend.app.models.user import User
except ImportError:
    from app.core.spatial import haversine_km
    from app.models.checkin import CheckIn
    from app.models.place import Place
    from app.models.user import User


_BASELINE_CACHE: Dict[str, Dict[str, Any]] = {}
_BASELINE_LOCK = threading.Lock()


def clear_drift_baseline_cache():
    """Clears precomputed training drift baseline cache."""
    with _BASELINE_LOCK:
        _BASELINE_CACHE.clear()


def _calculate_psi(baseline_counts: Dict[int, int], target_counts: Dict[int, int], bins: List[int]) -> float:
    """
    Computes Population Stability Index (PSI) across discrete bins with Laplace smoothing.
    PSI = sum((target_pct - baseline_pct) * ln(target_pct / baseline_pct))
    """
    total_base = sum(baseline_counts.values())
    total_target = sum(target_counts.values())

    if total_base == 0 or total_target == 0:
        return 0.0

    epsilon = 1e-4
    psi = 0.0

    for b in bins:
        b_cnt = baseline_counts.get(b, 0)
        t_cnt = target_counts.get(b, 0)

        p_base = (b_cnt / total_base) + epsilon
        p_target = (t_cnt / total_target) + epsilon

        psi += (p_target - p_base) * math.log(p_target / p_base)

    return round(max(0.0, psi), 4)


def _calculate_tvd(base_dist: Dict[str, float], target_dist: Dict[str, float]) -> float:
    """
    Computes Total Variation Distance (TVD) between two discrete categorical distributions.
    TVD = 0.5 * sum(|P(c) - Q(c)|)
    Range: [0.0, 1.0]
    """
    all_categories = set(base_dist.keys()) | set(target_dist.keys())
    if not all_categories:
        return 0.0

    tvd = 0.5 * sum(abs(base_dist.get(c, 0.0) - target_dist.get(c, 0.0)) for c in all_categories)
    return round(tvd, 4)


def _calc_mean_step_dist(records: List[Any]) -> float:
    """Calculates average inter-visit haversine distance between consecutive check-ins of same user."""
    if len(records) < 2:
        return 0.0
    dists: List[float] = []
    for i in range(1, len(records)):
        u_prev = records[i - 1][0] if isinstance(records[i - 1], (tuple, list)) else records[i - 1].user_id
        u_curr = records[i][0] if isinstance(records[i], (tuple, list)) else records[i].user_id
        if u_curr == u_prev:
            lat_p = records[i - 1][2] if isinstance(records[i - 1], (tuple, list)) else records[i - 1].lat
            lon_p = records[i - 1][3] if isinstance(records[i - 1], (tuple, list)) else records[i - 1].lon
            lat_c = records[i][2] if isinstance(records[i], (tuple, list)) else records[i].lat
            lon_c = records[i][3] if isinstance(records[i], (tuple, list)) else records[i].lon
            d = haversine_km(lat_p, lon_p, lat_c, lon_c)
            dists.append(d)
    return round(sum(dists) / max(1, len(dists)), 2) if dists else 0.0


def get_train_baseline(db: Session, city: Optional[str] = None) -> Dict[str, Any]:
    """
    Recomputes or retrieves cached distribution baselines strictly from the TRAIN split rows:
    - hour-of-day distribution
    - venue category distribution
    - seen place_id set
    - inter-visit mean step distance (km)
    Supports 'global', 'NYC', and 'TKY' subsets.
    """
    cache_key = "NYC" if city == "NYC" else "TKY" if city in ("TKY", "Tokyo") else "global"

    with _BASELINE_LOCK:
        if cache_key in _BASELINE_CACHE:
            return _BASELINE_CACHE[cache_key]

        # Fast tuple fetch of all TRAIN rows
        train_rows = (
            db.query(CheckIn.user_id, CheckIn.place_id, CheckIn.lat, CheckIn.lon, CheckIn.timestamp)
            .filter(CheckIn.split_tag == "train")
            .order_by(CheckIn.user_id, CheckIn.timestamp.asc())
            .all()
        )

        places_map = {p[0]: p[1] for p in db.query(Place.place_id, Place.category).all()}
        user_names = {u[0]: u[1] for u in db.query(User.id, User.name).all()}

        # Partition by city
        city_subsets: Dict[str, List[Any]] = {"global": train_rows, "NYC": [], "TKY": []}
        for r in train_rows:
            uname = user_names.get(r[0], "")
            if uname.startswith("NYC"):
                city_subsets["NYC"].append(r)
            elif uname.startswith("TKY"):
                city_subsets["TKY"].append(r)

        for key, rows in city_subsets.items():
            tot = len(rows)
            h_counts = Counter(r[4].hour for r in rows)
            c_counts = Counter(places_map.get(r[1], "Other") for r in rows)
            tot_cat = sum(c_counts.values()) or 1
            c_dist = {k: v / tot_cat for k, v in c_counts.items()}
            p_set = set(r[1] for r in rows)
            mean_dist = _calc_mean_step_dist(rows)

            _BASELINE_CACHE[key] = {
                "city": key,
                "total_samples": tot,
                "hour_counts": dict(h_counts),
                "category_counts": dict(c_counts),
                "category_dist": c_dist,
                "place_ids": p_set,
                "place_count": len(p_set),
                "mean_step_dist_km": mean_dist,
            }

        return _BASELINE_CACHE[cache_key]


def compute_data_drift(
    db: Session,
    user_id: Optional[Union[str, int]] = None,
    city: Optional[str] = None,
    target_window_days: int = 14,
) -> Dict[str, Any]:
    """
    Computes multi-dimensional statistical data drift metrics by comparing
    production target check-ins against the historical training baseline.
    Supports filtering by user_id or city.
    """
    baseline_city = "global"

    if user_id is not None:
        # Resolve user by ID or name
        user = None
        str_uid = str(user_id)
        if str_uid.isdigit():
            user = db.query(User).filter(User.id == int(str_uid)).first()
        if user is None:
            user = db.query(User).filter(User.name == str_uid).first()
        if user is None:
            user = db.query(User).filter(User.email.like(f"{str_uid.lower()}%")).first()

        resolved_id = user.id if user else (int(str_uid) if str_uid.isdigit() else None)
        if resolved_id is None:
            return {
                "status": "HEALTHY",
                "psi_score": 0.0,
                "category_tvd": 0.0,
                "unseen_place_rate": 0.0,
                "avg_distance_shift_km": 0.0,
                "baseline_samples": 0,
                "target_samples": 0,
                "recommendation": f"User {user_id} not found in database.",
                "city": city or "unknown",
                "user_id": str(user_id),
                "timestamp": datetime.now(timezone.utc).isoformat(),
            }

        uname = user.name if user else ""
        if uname.startswith("NYC"):
            baseline_city = "NYC"
        elif uname.startswith("TKY"):
            baseline_city = "TKY"
        elif city:
            baseline_city = "NYC" if city == "NYC" else "TKY" if city in ("TKY", "Tokyo") else "global"

        # Fetch this user's check-ins
        u_checkins = (
            db.query(CheckIn.user_id, CheckIn.place_id, CheckIn.lat, CheckIn.lon, CheckIn.timestamp, CheckIn.split_tag)
            .filter(CheckIn.user_id == resolved_id)
            .order_by(CheckIn.timestamp.asc())
            .all()
        )
        target_checkins = [c for c in u_checkins if c[5] in ("val", "test")]
        if not target_checkins and u_checkins:
            # Fallback to recent 20%
            cutoff_idx = max(1, int(len(u_checkins) * 0.8))
            target_checkins = u_checkins[cutoff_idx:]

    elif city is not None:
        baseline_city = "NYC" if city == "NYC" else "TKY" if city in ("TKY", "Tokyo") else "global"
        prefix = "NYC" if baseline_city == "NYC" else "TKY" if baseline_city == "TKY" else ""
        target_query = (
            db.query(CheckIn.user_id, CheckIn.place_id, CheckIn.lat, CheckIn.lon, CheckIn.timestamp, CheckIn.split_tag)
            .filter(CheckIn.split_tag.in_(["val", "test"]))
        )
        if prefix:
            target_query = target_query.join(User, CheckIn.user_id == User.id).filter(User.name.like(f"{prefix}%"))
        target_checkins = target_query.order_by(CheckIn.timestamp.asc()).all()

    else:
        # Global target: all validation and test check-ins
        target_checkins = (
            db.query(CheckIn.user_id, CheckIn.place_id, CheckIn.lat, CheckIn.lon, CheckIn.timestamp, CheckIn.split_tag)
            .filter(CheckIn.split_tag.in_(["val", "test"]))
            .order_by(CheckIn.timestamp.asc())
            .all()
        )

    # Fallback to recent window if no split tags found
    if not target_checkins:
        max_ts = db.query(CheckIn.timestamp).order_by(CheckIn.timestamp.desc()).first()
        if max_ts and max_ts[0]:
            cutoff = max_ts[0] - timedelta(days=target_window_days)
            target_checkins = (
                db.query(CheckIn.user_id, CheckIn.place_id, CheckIn.lat, CheckIn.lon, CheckIn.timestamp, CheckIn.split_tag)
                .filter(CheckIn.timestamp >= cutoff)
                .order_by(CheckIn.timestamp.asc())
                .all()
            )

    # Get baseline distribution
    baseline = get_train_baseline(db, city=baseline_city)

    if not target_checkins or baseline["total_samples"] == 0:
        return {
            "status": "HEALTHY",
            "psi_score": 0.0,
            "category_tvd": 0.0,
            "unseen_place_rate": 0.0,
            "avg_distance_shift_km": 0.0,
            "baseline_mean_distance_km": baseline.get("mean_step_dist_km", 0.0),
            "target_mean_distance_km": 0.0,
            "baseline_samples": baseline["total_samples"],
            "target_samples": len(target_checkins),
            "hour_psi": 0.0,
            "recommendation": "Insufficient data to compute drift metrics.",
            "city": baseline_city,
            "user_id": str(user_id) if user_id is not None else None,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }

    places_map = {p[0]: p[1] for p in db.query(Place.place_id, Place.category).all()}

    # A. Hour-of-Day Population Stability Index (PSI)
    hour_bins = list(range(24))
    target_hours = Counter(c[4].hour for c in target_checkins)
    hour_psi = _calculate_psi(baseline["hour_counts"], target_hours, hour_bins)

    # B. Category Distribution Shift (TVD)
    target_cats = Counter(places_map.get(c[1], "Other") for c in target_checkins)
    tot_target_cats = sum(target_cats.values()) or 1
    target_cat_dist = {k: v / tot_target_cats for k, v in target_cats.items()}
    cat_tvd = _calculate_tvd(baseline["category_dist"], target_cat_dist)

    # C. Unseen Place Rate
    target_place_ids = [c[1] for c in target_checkins]
    unseen_count = sum(1 for pid in target_place_ids if pid not in baseline["place_ids"])
    unseen_rate = round(unseen_count / max(1, len(target_place_ids)), 4)

    # D. Inter-Visit Distance Shift
    base_mean_dist = baseline["mean_step_dist_km"]
    target_mean_dist = _calc_mean_step_dist(target_checkins)
    dist_shift = round(abs(target_mean_dist - base_mean_dist), 2)

    # E. Assign Overall Status
    if hour_psi < 0.10 and unseen_rate < 0.15:
        status = "HEALTHY"
        rec = "Distributions are stable. No model retraining required."
    elif hour_psi <= 0.25 or unseen_rate <= 0.30:
        status = "WARNING"
        rec = "Moderate mobility or temporal shift detected. Monitor validation performance."
    else:
        status = "DRIFT_DETECTED"
        rec = "Significant distribution drift detected. Triggering data pipeline retraining recommended."

    return {
        "status": status,
        "psi_score": hour_psi,
        "category_tvd": cat_tvd,
        "unseen_place_rate": unseen_rate,
        "avg_distance_shift_km": dist_shift,
        "baseline_mean_distance_km": base_mean_dist,
        "target_mean_distance_km": target_mean_dist,
        "baseline_samples": baseline["total_samples"],
        "target_samples": len(target_checkins),
        "hour_psi": hour_psi,
        "recommendation": rec,
        "city": baseline_city,
        "user_id": str(user_id) if user_id is not None else None,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
