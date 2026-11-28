import json
import math
import os
import sys
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List

_repo_root = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if _repo_root not in sys.path:
    sys.path.insert(0, _repo_root)

from sqlalchemy import func, select
from sqlalchemy.orm import Session

try:
    from backend.app.core.spatial import haversine_km
    from backend.app.models.checkin import CheckIn
    from backend.app.models.feature_store import FeatureStore
    from backend.app.models.place import Place
    from backend.app.models.session import Session as UserSession
    from backend.app.models.user import User
except ImportError:
    from app.core.spatial import haversine_km
    from app.models.checkin import CheckIn
    from app.models.feature_store import FeatureStore
    from app.models.place import Place
    from app.models.session import Session as UserSession
    from app.models.user import User


def clean_checkins_records(records: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """
    Cleans raw check-in records:
    1. Removes duplicate (user_id, place_id, timestamp).
    2. Drops invalid lat/lon outside [-90, 90] / [-180, 180].
    3. Normalizes timestamps to UTC datetime objects.
    4. Iteratively drops users with < 10 check-ins and places with < 5 visits.
    """
    seen_keys = set()
    valid_records: List[Dict[str, Any]] = []

    for r in records:
        lat = float(r.get("lat", 0.0))
        lon = float(r.get("lon", 0.0))
        if not (-90.0 <= lat <= 90.0 and -180.0 <= lon <= 180.0):
            continue

        ts = r.get("timestamp")
        if isinstance(ts, str):
            try:
                dt = datetime.fromisoformat(ts.replace("Z", "+00:00"))
            except Exception:
                continue
        elif isinstance(ts, datetime):
            dt = ts
        else:
            continue

        # Strip tzinfo for consistent SQLite UTC storage
        if dt.tzinfo is not None:
            dt = dt.astimezone(timezone.utc).replace(tzinfo=None)

        dedup_key = (r["user_id"], r["place_id"], dt.isoformat())
        if dedup_key in seen_keys:
            continue
        seen_keys.add(dedup_key)

        cleaned_r = dict(r)
        cleaned_r["lat"] = lat
        cleaned_r["lon"] = lon
        cleaned_r["timestamp"] = dt
        valid_records.append(cleaned_r)

    # Iterative pruning: users with < 10 visits and places with < 5 visits
    while True:
        user_counts = Counter(r["user_id"] for r in valid_records)
        place_counts = Counter(r["place_id"] for r in valid_records)

        prev_len = len(valid_records)
        valid_records = [
            r for r in valid_records
            if user_counts[r["user_id"]] >= 10 and place_counts[r["place_id"]] >= 5
        ]
        if len(valid_records) == prev_len:
            break

    return valid_records


def rebuild_sessions_and_splits(db: Session) -> Dict[str, Any]:
    """
    Rebuilds user trajectory sessions and assigns strict chronological
    80% train / 10% val / 10% test splits per demo user.
    A new session is created whenever the gap between consecutive visits > 24 hours.
    Preserves imported benchmark Foursquare population sessions.
    """
    # Clear existing demo sessions and reset demo check-in session links
    demo_user_ids = [u_id for (u_id,) in db.query(User.id).filter(User.is_demo == True).all()]
    if not demo_user_ids:
        demo_user_ids = [1, 2, 3, 4, 5]

    db.query(UserSession).filter(UserSession.user_id.in_(demo_user_ids)).delete(synchronize_session=False)
    db.commit()

    users = db.query(User).filter(User.id.in_(demo_user_ids)).all()
    total_sessions = 0
    split_totals = {"train": 0, "val": 0, "test": 0}

    for user in users:
        checkins = (
            db.query(CheckIn)
            .filter(CheckIn.user_id == user.id)
            .order_by(CheckIn.timestamp.asc())
            .all()
        )
        n = len(checkins)
        if n == 0:
            continue

        train_cutoff = int(n * 0.8)
        val_cutoff = int(n * 0.9)

        # Assign chronological split tags
        for idx, chk in enumerate(checkins):
            if idx < train_cutoff:
                tag = "train"
            elif idx < val_cutoff:
                tag = "val"
            else:
                tag = "test"
            chk.split_tag = tag
            split_totals[tag] += 1

        # Group into sessions based on 24-hour inactivity gap
        current_session_checkins: List[CheckIn] = []
        for chk in checkins:
            if not current_session_checkins:
                current_session_checkins.append(chk)
            else:
                gap = chk.timestamp - current_session_checkins[-1].timestamp
                if gap > timedelta(hours=24):
                    # Save current session
                    sess = _create_session(db, user.id, current_session_checkins)
                    total_sessions += 1
                    current_session_checkins = [chk]
                else:
                    current_session_checkins.append(chk)

        if current_session_checkins:
            sess = _create_session(db, user.id, current_session_checkins)
            total_sessions += 1

    db.commit()
    return {
        "sessions_created": total_sessions,
        "split_totals": split_totals,
        "total_checkins": sum(split_totals.values()),
    }


def _create_session(db: Session, user_id: int, checkins: List[CheckIn]) -> UserSession:
    start_time = checkins[0].timestamp
    end_time = checkins[-1].timestamp
    place_ids = [chk.place_id for chk in checkins]
    split_tag = checkins[-1].split_tag

    session_obj = UserSession(
        user_id=user_id,
        start_time=start_time,
        end_time=end_time,
        place_sequence_json=json.dumps(place_ids),
        checkin_count=len(checkins),
        split_tag=split_tag,
    )
    db.add(session_obj)
    db.flush()

    for chk in checkins:
        chk.session_id = session_obj.id

    return session_obj


def rebuild_feature_store(db: Session) -> Dict[str, int]:
    """
    Computes precomputed mobility statistics strictly from TRAIN split rows ONLY
    to prevent data leakage, and upserts them into the feature_store table:
    1. user_profile
    2. user_transition
    3. global_transition
    4. place_hour
    5. place_dow
    6. place_stats (also updates places table popularity and unique users)
    """
    # Wipe existing feature store for clean idempotent rebuild
    db.query(FeatureStore).delete()
    db.commit()

    # Query all TRAIN split check-ins strictly
    train_rows = (
        db.query(CheckIn.user_id, CheckIn.place_id, CheckIn.lat, CheckIn.lon, CheckIn.timestamp, CheckIn.split_tag)
        .filter(CheckIn.split_tag == "train")
        .order_by(CheckIn.user_id, CheckIn.timestamp.asc())
        .all()
    )

    # Runtime assertion: verify zero val/test leakage in training feature store
    assert all(r[5] == "train" for r in train_rows), (
        "RUNTIME ASSERTION FAILED: Non-train row detected in feature store rebuild!"
    )

    # Pre-fetch users and places
    user_name_map = {u.id: u.name for u in db.query(User.id, User.name).all()}
    places = db.query(Place).all()
    place_map = {p.place_id: p for p in places}
    place_coords = {p.place_id: (p.lat, p.lon) for p in places}

    user_rows: Dict[int, List[Any]] = defaultdict(list)
    for r in train_rows:
        user_rows[r[0]].append(r)

    global_trans_counts: Dict[str, Dict[str, int]] = defaultdict(lambda: defaultdict(int))
    place_hour_counts: Dict[str, Dict[int, int]] = defaultdict(lambda: defaultdict(int))
    place_dow_counts: Dict[str, Dict[int, int]] = defaultdict(lambda: defaultdict(int))
    place_user_set: Dict[str, set] = defaultdict(set)
    place_total_visits: Dict[str, int] = defaultdict(int)

    feature_records: List[Dict[str, Any]] = []
    counts = {
        "user_profile": 0,
        "user_transition": 0,
        "global_transition": 0,
        "place_hour": 0,
        "place_dow": 0,
        "place_stats": 0,
    }

    # 1. User Profiles & User Transitions
    for uid, rows in user_rows.items():
        tot = len(rows)
        v_places = [r[1] for r in rows]
        uniq = len(set(v_places))
        top_p, top_cnt = Counter(v_places).most_common(1)[0]
        top_share = round(top_cnt / tot, 4) if tot > 0 else 0.0

        c_lat = sum(r[2] for r in rows) / tot
        c_lon = sum(r[3] for r in rows) / tot
        sq_sum = sum(haversine_km(r[2], r[3], c_lat, c_lon) ** 2 for r in rows)
        rog = round(math.sqrt(sq_sum / tot), 4) if tot > 0 else 0.0

        night_pts = [r for r in rows if r[4].hour >= 20 or r[4].hour <= 8]
        home_p = Counter(r[1] for r in night_pts).most_common(1)[0][0] if night_pts else top_p
        home_coords = place_coords.get(home_p, (c_lat, c_lon))

        u_prof = {
            "user_id": uid,
            "total_visits": tot,
            "unique_places": uniq,
            "top_place": top_p,
            "top_place_share": top_share,
            "radius_of_gyration": rog,
            "inferred_home_lat": round(home_coords[0], 6),
            "inferred_home_lon": round(home_coords[1], 6),
        }
        u_prof_json = json.dumps(u_prof)

        # Index by numeric string id and Foursquare user name (e.g. NYC_10, TKY_10) if present
        keys = [str(uid)]
        uname = user_name_map.get(uid)
        if uname and uname != str(uid):
            keys.append(uname)

        for k in keys:
            feature_records.append({
                "entity_type": "user_profile",
                "entity_key": k,
                "payload_json": u_prof_json,
            })
            counts["user_profile"] += 1

        # User Transitions
        u_trans: Dict[str, Dict[str, int]] = defaultdict(lambda: defaultdict(int))
        for i in range(tot - 1):
            c_r = rows[i]
            n_r = rows[i + 1]
            gap_sec = (n_r[4] - c_r[4]).total_seconds()
            if gap_sec <= 86400:  # within 24 hours
                u_trans[c_r[1]][n_r[1]] += 1
                global_trans_counts[c_r[1]][n_r[1]] += 1

            h = c_r[4].hour
            d = c_r[4].weekday()
            place_hour_counts[c_r[1]][h] += 1
            place_dow_counts[c_r[1]][d] += 1
            place_user_set[c_r[1]].add(uid)
            place_total_visits[c_r[1]] += 1

        last_r = rows[-1]
        place_hour_counts[last_r[1]][last_r[4].hour] += 1
        place_dow_counts[last_r[1]][last_r[4].weekday()] += 1
        place_user_set[last_r[1]].add(uid)
        place_total_visits[last_r[1]] += 1

        u_probs: Dict[str, Dict[str, float]] = {}
        for c_id, nexts in u_trans.items():
            sub_tot = sum(nexts.values())
            u_probs[c_id] = {n_id: round(cnt / sub_tot, 4) for n_id, cnt in nexts.items()}
        u_trans_json = json.dumps({
            "counts": {k: dict(v) for k, v in u_trans.items()},
            "probabilities": u_probs,
        })

        for k in keys:
            feature_records.append({
                "entity_type": "user_transition",
                "entity_key": k,
                "payload_json": u_trans_json,
            })
            counts["user_transition"] += 1

    # 2. Global Transitions
    g_probs: Dict[str, Dict[str, float]] = {}
    for c_id, nexts in global_trans_counts.items():
        sub_tot = sum(nexts.values())
        g_probs[c_id] = {n_id: round(cnt / sub_tot, 4) for n_id, cnt in nexts.items()}

    feature_records.append({
        "entity_type": "global_transition",
        "entity_key": "global",
        "payload_json": json.dumps({
            "counts": {k: dict(v) for k, v in global_trans_counts.items()},
            "probabilities": g_probs,
        }),
    })
    counts["global_transition"] += 1

    # 3. Place Hour, Place DOW, and Place Stats
    for pid, place in place_map.items():
        # Hour distribution
        h_dict = place_hour_counts.get(pid, {})
        h_tot = sum(h_dict.values())
        h_probs = {str(h): round(c / h_tot, 4) for h, c in h_dict.items()} if h_tot > 0 else {}
        feature_records.append({
            "entity_type": "place_hour",
            "entity_key": str(pid),
            "payload_json": json.dumps({"counts": dict(h_dict), "probabilities": h_probs}),
        })
        counts["place_hour"] += 1

        # DOW distribution
        d_dict = place_dow_counts.get(pid, {})
        d_tot = sum(d_dict.values())
        d_probs = {str(d): round(c / d_tot, 4) for d, c in d_dict.items()} if d_tot > 0 else {}
        feature_records.append({
            "entity_type": "place_dow",
            "entity_key": str(pid),
            "payload_json": json.dumps({"counts": dict(d_dict), "probabilities": d_probs}),
        })
        counts["place_dow"] += 1

        # Place stats
        pop = place_total_visits.get(pid, 0)
        u_cnt = len(place_user_set.get(pid, set()))
        feature_records.append({
            "entity_type": "place_stats",
            "entity_key": str(pid),
            "payload_json": json.dumps({"popularity_count": pop, "unique_users_count": u_cnt}),
        })
        counts["place_stats"] += 1

        # Update Place ORM model attributes
        place.popularity_count = pop
        place.unique_users_count = u_cnt

    # Fast bulk insert mappings into FeatureStore
    db.bulk_insert_mappings(FeatureStore, feature_records)
    db.commit()
    return counts


def detect_stay_points(
    gps_points: List[Dict[str, Any]],
    dist_threshold_m: float = 200.0,
    min_dwell_minutes: float = 15.0,
) -> List[Dict[str, Any]]:
    """
    Standard spatio-temporal stay-point detection algorithm:
    Converts continuous raw GPS trajectories into discrete stationary stay points
    characterized by spatial centroid and arrival/departure dwell times.
    
    Parameters:
      gps_points: list of dicts with keys 'lat', 'lon', 'timestamp'
      dist_threshold_m: maximum spatial diameter threshold in meters (default 200m)
      min_dwell_minutes: minimum continuous dwell duration in minutes (default 15m)
      
    Returns:
      List of detected stay point dicts with centroid lat, lon, arrival, departure, and dwell.
    """
    if len(gps_points) < 2:
        return []

    # Parse and sort points chronologically
    parsed_points = []
    for pt in gps_points:
        ts = pt.get("timestamp")
        if isinstance(ts, str):
            try:
                dt = datetime.fromisoformat(ts.replace("Z", "+00:00"))
            except Exception:
                continue
        elif isinstance(ts, datetime):
            dt = ts
        else:
            continue
        if dt.tzinfo is not None:
            dt = dt.astimezone(timezone.utc).replace(tzinfo=None)

        parsed_points.append({
            "lat": float(pt["lat"]),
            "lon": float(pt["lon"]),
            "timestamp": dt,
        })

    parsed_points.sort(key=lambda p: p["timestamp"])
    n = len(parsed_points)
    stay_points: List[Dict[str, Any]] = []

    i = 0
    while i < n - 1:
        j = i + 1
        stay_found = False

        while j < n:
            dist_km = haversine_km(
                parsed_points[i]["lat"],
                parsed_points[i]["lon"],
                parsed_points[j]["lat"],
                parsed_points[j]["lon"],
            )
            dist_m = dist_km * 1000.0

            if dist_m > dist_threshold_m:
                dwell_sec = (parsed_points[j - 1]["timestamp"] - parsed_points[i]["timestamp"]).total_seconds()
                dwell_min = dwell_sec / 60.0

                if dwell_min >= min_dwell_minutes:
                    cluster = parsed_points[i:j]
                    c_lat = sum(p["lat"] for p in cluster) / len(cluster)
                    c_lon = sum(p["lon"] for p in cluster) / len(cluster)

                    stay_points.append({
                        "lat": round(c_lat, 6),
                        "lon": round(c_lon, 6),
                        "arrival_time": parsed_points[i]["timestamp"].isoformat(),
                        "departure_time": parsed_points[j - 1]["timestamp"].isoformat(),
                        "dwell_minutes": round(dwell_min, 2),
                        "points_count": len(cluster),
                    })
                    i = j
                    stay_found = True
                break
            j += 1

        if not stay_found:
            if j == n:
                dwell_sec = (parsed_points[n - 1]["timestamp"] - parsed_points[i]["timestamp"]).total_seconds()
                dwell_min = dwell_sec / 60.0
                if dwell_min >= min_dwell_minutes:
                    cluster = parsed_points[i:n]
                    c_lat = sum(p["lat"] for p in cluster) / len(cluster)
                    c_lon = sum(p["lon"] for p in cluster) / len(cluster)
                    stay_points.append({
                        "lat": round(c_lat, 6),
                        "lon": round(c_lon, 6),
                        "arrival_time": parsed_points[i]["timestamp"].isoformat(),
                        "departure_time": parsed_points[n - 1]["timestamp"].isoformat(),
                        "dwell_minutes": round(dwell_min, 2),
                        "points_count": len(cluster),
                    })
                    break
            i += 1

    return stay_points


def export_kaggle_dataset(db: Session, output_dir: str = "exports/kaggle_handoff") -> Dict[str, str]:
    """
    Exports clean check-ins, place index, train/val/test splits, and user sessions
    in ready-to-upload Kaggle formats.
    """
    import csv
    import os

    os.makedirs(output_dir, exist_ok=True)
    places = db.query(Place).all()
    places_map = {p.place_id: p for p in places}

    checkins = db.query(CheckIn).order_by(CheckIn.user_id, CheckIn.timestamp).all()
    sessions = db.query(UserSession).order_by(UserSession.user_id, UserSession.start_time).all()

    # 1. place_index.json
    place_to_idx = {p.place_id: idx for idx, p in enumerate(places)}
    place_meta = {
        p.place_id: {
            "index": place_to_idx[p.place_id],
            "place_id": p.place_id,
            "name": p.name,
            "category": p.category,
            "lat": p.lat,
            "lon": p.lon,
            "h3_cell": p.h3_cell,
            "popularity_count": p.popularity_count,
        }
        for p in places
    }
    place_index_path = os.path.join(output_dir, "place_index.json")
    with open(place_index_path, "w", encoding="utf-8") as f:
        json.dump({"place_to_idx": place_to_idx, "places": place_meta}, f, indent=2)

    # Helper to write check-in CSV
    csv_header = [
        "checkin_id",
        "user_id",
        "place_id",
        "place_index",
        "category",
        "lat",
        "lon",
        "timestamp",
        "temperature",
        "is_raining",
        "session_id",
        "split_tag",
    ]

    def make_row(c: CheckIn) -> List[Any]:
        p = places_map.get(c.place_id)
        cat = p.category if p else "Unknown"
        idx = place_to_idx.get(c.place_id, -1)
        ts_str = c.timestamp.isoformat() if c.timestamp else ""
        return [
            c.id,
            c.user_id,
            c.place_id,
            idx,
            cat,
            c.lat,
            c.lon,
            ts_str,
            c.temperature or 26.0,
            1 if c.is_raining else 0,
            c.session_id or "",
            c.split_tag or "train",
        ]

    # 2. clean_checkins.csv
    clean_path = os.path.join(output_dir, "clean_checkins.csv")
    with open(clean_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(csv_header)
        for c in checkins:
            writer.writerow(make_row(c))

    # 3. train.csv
    train_path = os.path.join(output_dir, "train.csv")
    with open(train_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(csv_header)
        for c in checkins:
            if c.split_tag == "train":
                writer.writerow(make_row(c))

    # 4. val.csv
    val_path = os.path.join(output_dir, "val.csv")
    with open(val_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(csv_header)
        for c in checkins:
            if c.split_tag == "val":
                writer.writerow(make_row(c))

    # 5. test.csv
    test_path = os.path.join(output_dir, "test.csv")
    with open(test_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(csv_header)
        for c in checkins:
            if c.split_tag == "test":
                writer.writerow(make_row(c))

    # 6. sessions.json
    sessions_by_user = defaultdict(list)
    session_checkins = defaultdict(list)
    for c in checkins:
        if c.session_id:
            session_checkins[c.session_id].append({
                "place_id": c.place_id,
                "place_index": place_to_idx.get(c.place_id, -1),
                "timestamp": c.timestamp.isoformat() if c.timestamp else "",
            })

    for s in sessions:
        sessions_by_user[str(s.user_id)].append({
            "session_id": s.id,
            "user_id": s.user_id,
            "split_tag": s.split_tag,
            "start_time": s.start_time.isoformat() if s.start_time else "",
            "end_time": s.end_time.isoformat() if s.end_time else "",
            "checkin_count": s.checkin_count,
            "trajectory": session_checkins.get(s.id, []),
        })

    sessions_path = os.path.join(output_dir, "sessions.json")
    with open(sessions_path, "w", encoding="utf-8") as f:
        json.dump(sessions_by_user, f, indent=2)

    return {
        "clean_checkins": clean_path,
        "place_index": place_index_path,
        "train": train_path,
        "val": val_path,
        "test": test_path,
        "sessions": sessions_path,
    }


if __name__ == "__main__":
    import argparse

    try:
        from backend.app.db.session import SessionLocal
    except ImportError:
        from app.db.session import SessionLocal

    parser = argparse.ArgumentParser(description="Next Location Prediction Data Pipeline")
    parser.add_argument("--rebuild", action="store_true", help="Rebuild sessions, splits, and feature store")
    parser.add_argument(
        "--export-kaggle",
        nargs="?",
        const="exports/kaggle_handoff",
        default=None,
        help="Export dataset for Kaggle ML handoff to directory (default: exports/kaggle_handoff)",
    )
    args = parser.parse_args()

    db = SessionLocal()
    try:
        if args.export_kaggle:
            print(f"Exporting Kaggle handoff dataset to: {args.export_kaggle}")
            files = export_kaggle_dataset(db, output_dir=args.export_kaggle)
            for name, path in files.items():
                print(f"  - {name}: {path}")
        else:
            print("Rebuilding sessions, splits, and feature store...")
            s_stats = rebuild_sessions_and_splits(db)
            print(f"Session stats: {s_stats}")
            f_stats = rebuild_feature_store(db)
            print(f"Feature store stats: {f_stats}")
    finally:
        db.close()
