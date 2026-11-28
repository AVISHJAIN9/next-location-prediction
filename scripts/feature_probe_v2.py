#!/usr/bin/env python3
"""
scripts/feature_probe_v2.py
Evidence-based feature definition probe for XGBoost (ml_models/artifacts/v3_ensemble/xgb_model.ubj).
Evaluates candidate definitions for:
  (a) time_since_last: units (minutes / seconds / hours) and first-check-in fallback
  (b) dist_from_prev: units (km / metres) and first-check-in fallback; speed_est units and time_since_last == 0 handling
  (c) visits_last_24h: rolling window (includes current vs previous only)
  (d) user_stats: TRAIN-only vs full history leakage; unseen/short-history fallback
  (e) place / lat / lon: current place vs target place

Delivered XGBoost-alone benchmark numbers:
  Acc@1 : 0.3554
  Acc@5 : 0.6401
  Acc@10: 0.7286
Accept within 1 pp (0.0100).
"""
from collections import Counter, defaultdict
import csv
from datetime import datetime, timedelta
import json
import math
import os
import random
import sys
import time
from typing import Any, Dict, List, Tuple

_repo_root = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if _repo_root not in sys.path:
    sys.path.insert(0, _repo_root)

import numpy as np
import xgboost as xgb

from backend.app.db.session import SessionLocal
from backend.app.models.checkin import CheckIn
from backend.app.models.user import User

ARTIFACT_DIR = os.path.join(_repo_root, "ml_models", "artifacts", "v3_ensemble")


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlam = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2.0) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlam / 2.0) ** 2
    return 2.0 * r * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))


def compute_time_bucket(hour: int) -> int:
    if 5 <= hour <= 11:
        return 1
    elif 12 <= hour <= 16:
        return 2
    elif 17 <= hour <= 20:
        return 3
    return 0


def main():
    print("=" * 80)
    print("EVIDENCE-BASED PROBE: FEATURES (a) THROUGH (e)")
    print("=" * 80)

    model_path = os.path.join(ARTIFACT_DIR, "xgb_model.ubj")
    booster = xgb.Booster({"nthread": 4})
    booster.load_model(model_path)
    feature_names = booster.feature_names

    with open(os.path.join(ARTIFACT_DIR, "place_index.json")) as f:
        meta = json.load(f)
    p2i = meta["place_to_idx"]

    with open(os.path.join(ARTIFACT_DIR, "places_meta.csv")) as f:
        places_meta = {r["venueId"]: r for r in csv.DictReader(f)}

    pm_cats_70 = sorted(list(set(r["category"] for r in places_meta.values())))
    raw_cats_73 = sorted(list(set(pm_cats_70) | {"Convenience Store", "Market", "Scenic Lookout"}))
    cat_map_73 = {c: i for i, c in enumerate(raw_cats_73)}

    tz_offsets = {}
    with open(os.path.join(_repo_root, "data", "raw", "dataset_TSMC2014_NYC.txt")) as f:
        for line in f:
            parts = line.strip().split("\t")
            if len(parts) >= 8: tz_offsets["NYC_" + parts[0]] = int(parts[6])
    with open(os.path.join(_repo_root, "data", "raw", "dataset_TSMC2014_TKY.txt")) as f:
        for line in f:
            parts = line.strip().split("\t")
            if len(parts) >= 8: tz_offsets["TKY_" + parts[0]] = int(parts[6])

    print("Loading test dataset from database...")
    db = SessionLocal()
    users = db.query(User).filter(User.id >= 10).all()
    uid_to_name = {u.id: u.name for u in users}

    checkins = (
        db.query(CheckIn)
        .filter(CheckIn.user_id >= 10)
        .order_by(CheckIn.user_id, CheckIn.timestamp.asc())
        .all()
    )
    db.close()

    by_user = defaultdict(list)
    for c in checkins:
        by_user[c.user_id].append(c)

    # Train stats (strictly from train + seed)
    user_train_stats = {}
    # Leakage stats (all checkins)
    user_leak_stats = {}
    for uid, recs in by_user.items():
        train_pids = [p2i[c.place_id] for c in recs if c.split_tag in ("train", "seed")]
        if not train_pids:
            train_pids = [p2i[recs[0].place_id]]
        u_total = len(train_pids)
        u_uniq = len(set(train_pids))
        top_p, top_cnt = Counter(train_pids).most_common(1)[0]
        top_share = top_cnt / u_total
        user_train_stats[uid] = (u_total, u_uniq, top_p, top_share)

        all_pids = [p2i[c.place_id] for c in recs]
        top_p_leak, top_cnt_leak = Counter(all_pids).most_common(1)[0]
        user_leak_stats[uid] = (len(all_pids), len(set(all_pids)), top_p_leak, top_cnt_leak / len(all_pids))

    all_test_instances = []
    for uid, recs in by_user.items():
        u_name = uid_to_name.get(uid, "")
        tz_off = tz_offsets.get(u_name, -240 if "NYC" in u_name else 540)
        for i in range(1, len(recs)):
            if recs[i].split_tag == "test":
                all_test_instances.append((recs, i, tz_off))

    rng = random.Random(42)
    sample_20k = rng.sample(all_test_instances, 20000)
    print(f"Loaded {len(sample_20k):,} fixed test instances (seed 42).")

    # Evaluation harness
    def evaluate(
        time_unit: str = "minutes",      # 'minutes', 'seconds', 'hours'
        time_first_val: float = 60.0,    # fallback for first checkin (no prior)
        dist_unit: str = "km",           # 'km', 'meters'
        dist_first_val: float = 0.5,     # fallback for first checkin
        speed_unit: str = "km_h",        # 'km_h', 'm_s'
        speed_zero_rule: str = "zero",   # 'zero' or 'capped'
        v24_mode: str = "with_current",  # 'with_current' or 'prev_only'
        user_stats_mode: str = "train",  # 'train' or 'leak' or 'unseen_fallback'
        place_source: str = "current",   # 'current' or 'target'
    ) -> Tuple[float, float, float]:
        X, Y = [], []
        for recs, i, tz_off in sample_20k:
            target = p2i[recs[i].place_id]
            curr = recs[i-1]
            curr_pid = p2i[curr.place_id]
            lat = curr.lat
            lon = curr.lon
            cat_str = places_meta.get(curr.place_id, {}).get("category", "Unknown")
            cat_idx = cat_map_73.get(cat_str, 0)

            # Local timestamp
            dt = curr.timestamp + timedelta(minutes=tz_off)
            hour = dt.hour
            hour_sin = math.sin(2.0 * math.pi * hour / 24.0)
            hour_cos = math.cos(2.0 * math.pi * hour / 24.0)
            dow = dt.weekday()
            is_weekend = 1 if dow in (5, 6) else 0
            month = dt.month
            tb = compute_time_bucket(hour)

            # Sequential padding (-1)
            p1 = p2i[recs[i-2].place_id] if i >= 2 else -1
            p2 = p2i[recs[i-3].place_id] if i >= 3 else -1
            p3 = p2i[recs[i-4].place_id] if i >= 4 else -1

            # (a) time_since_last calculation
            has_prev = (i >= 2)
            if has_prev:
                delta_sec = max(0.0, (curr.timestamp - recs[i-2].timestamp).total_seconds())
                if time_unit == "minutes":
                    time_since_last = max(1.0, delta_sec) / 60.0
                elif time_unit == "seconds":
                    time_since_last = max(1.0, delta_sec)
                elif time_unit == "hours":
                    time_since_last = max(1.0, delta_sec) / 3600.0
            else:
                time_since_last = time_first_val

            # (b) dist_from_prev and speed_est calculation
            if has_prev:
                d_km = haversine_km(lat, lon, recs[i-2].lat, recs[i-2].lon)
                dist_prev = d_km if dist_unit == "km" else (d_km * 1000.0)

                # Speed
                if delta_sec <= 0.0 or delta_sec < 1.0:
                    speed = 0.0 if speed_zero_rule == "zero" else 160.0
                else:
                    hrs = delta_sec / 3600.0
                    spd = d_km / hrs
                    speed = min(spd, 160.0) if speed_unit == "km_h" else min((d_km * 1000.0) / delta_sec, 44.4)
            else:
                dist_prev = dist_first_val
                speed = 0.0

            # (c) visits_last_24h calculation
            cutoff_24h = curr.timestamp - timedelta(hours=24)
            if v24_mode == "with_current":
                # Includes curr (recs[i-1]) and all checkins up to curr
                v24 = sum(1 for c in recs[:i] if c.timestamp >= cutoff_24h)
            else:
                # Excludes curr, counts only earlier visits
                v24 = sum(1 for c in recs[:i-1] if c.timestamp >= cutoff_24h)

            # (d) user_stats
            if user_stats_mode == "train":
                u_total, u_uniq, top_p, top_share = user_train_stats[curr.user_id]
            elif user_stats_mode == "leak":
                u_total, u_uniq, top_p, top_share = user_leak_stats[curr.user_id]
            elif user_stats_mode == "unseen_fallback":
                u_total, u_uniq, top_p, top_share = (1.0, 1.0, curr_pid, 1.0)

            # (e) place / lat / lon feature origin
            if place_source == "current":
                f_place, f_lat, f_lon = curr_pid, lat, lon
            else:
                tgt_meta = places_meta.get(recs[i].place_id, {})
                f_place = target
                f_lat = float(tgt_meta.get("lat", lat))
                f_lon = float(tgt_meta.get("lon", lon))

            feat = [
                float(f_place), float(f_lat), float(f_lon), float(cat_idx),
                float(hour), float(hour_sin), float(hour_cos), float(dow), float(is_weekend),
                float(month), float(tb),
                float(p1), float(p2), float(p3),
                float(time_since_last), float(dist_prev), float(speed),
                float(v24), float(u_total), float(u_uniq), float(top_p), float(top_share)
            ]
            X.append(feat)
            Y.append(target)

        dmat = xgb.DMatrix(np.array(X, dtype=np.float32), feature_names=feature_names)
        preds = booster.predict(dmat)
        top1 = sum(1 for idx, y in enumerate(Y) if y == np.argmax(preds[idx]))
        top5 = sum(1 for idx, y in enumerate(Y) if y in np.argsort(preds[idx])[::-1][:5])
        top10 = sum(1 for idx, y in enumerate(Y) if y in np.argsort(preds[idx])[::-1][:10])
        n = len(Y)
        return top1 / n, top5 / n, top10 / n

    experiments = []

    print("\n--- 1. Testing Feature (e): place, lat, lon (Current vs Target) ---")
    for src in ["current", "target"]:
        t0 = time.time()
        a1, a5, a10 = evaluate(place_source=src)
        dur = round(time.time() - t0, 1)
        experiments.append(("Feature (e) place/lat/lon", f"Source = {src}", a1, a5, a10, dur))
        print(f"  place/lat/lon source = {src:<8} | Acc@1: {a1:.4f} | Acc@5: {a5:.4f} | Acc@10: {a10:.4f} ({dur}s)")

    print("\n--- 2. Testing Feature (a): time_since_last Units ---")
    for unit in ["minutes", "seconds", "hours"]:
        t0 = time.time()
        a1, a5, a10 = evaluate(time_unit=unit)
        dur = round(time.time() - t0, 1)
        experiments.append(("Feature (a) time unit", f"Unit = {unit}", a1, a5, a10, dur))
        print(f"  time_since_last unit = {unit:<8} | Acc@1: {a1:.4f} | Acc@5: {a5:.4f} | Acc@10: {a10:.4f} ({dur}s)")

    print("\n--- 3. Testing Feature (a): time_since_last First-Checkin Value ---")
    for fval in [60.0, 0.0, -1.0, 1440.0, 88294.0]:
        t0 = time.time()
        a1, a5, a10 = evaluate(time_first_val=fval)
        dur = round(time.time() - t0, 1)
        experiments.append(("Feature (a) 1st-chk time", f"Val = {fval}", a1, a5, a10, dur))
        print(f"  time_first_val = {str(fval):<8} | Acc@1: {a1:.4f} | Acc@5: {a5:.4f} | Acc@10: {a10:.4f} ({dur}s)")

    print("\n--- 4. Testing Feature (b): dist_from_prev Units ---")
    for unit in ["km", "meters"]:
        t0 = time.time()
        a1, a5, a10 = evaluate(dist_unit=unit)
        dur = round(time.time() - t0, 1)
        experiments.append(("Feature (b) dist unit", f"Unit = {unit}", a1, a5, a10, dur))
        print(f"  dist_from_prev unit = {unit:<8} | Acc@1: {a1:.4f} | Acc@5: {a5:.4f} | Acc@10: {a10:.4f} ({dur}s)")

    print("\n--- 5. Testing Feature (b): speed_est Units & time_since_last=0 rule ---")
    for spd_u, rule in [("km_h", "zero"), ("km_h", "capped"), ("m_s", "zero")]:
        t0 = time.time()
        a1, a5, a10 = evaluate(speed_unit=spd_u, speed_zero_rule=rule)
        dur = round(time.time() - t0, 1)
        experiments.append(("Feature (b) speed unit", f"Unit={spd_u}, dt=0:{rule}", a1, a5, a10, dur))
        print(f"  speed = {spd_u}, rule = {rule:<6} | Acc@1: {a1:.4f} | Acc@5: {a5:.4f} | Acc@10: {a10:.4f} ({dur}s)")

    print("\n--- 6. Testing Feature (c): visits_last_24h Window ---")
    for mode in ["with_current", "prev_only"]:
        t0 = time.time()
        a1, a5, a10 = evaluate(v24_mode=mode)
        dur = round(time.time() - t0, 1)
        experiments.append(("Feature (c) visits_24h", f"Mode = {mode}", a1, a5, a10, dur))
        print(f"  visits_last_24h mode = {mode:<12} | Acc@1: {a1:.4f} | Acc@5: {a5:.4f} | Acc@10: {a10:.4f} ({dur}s)")

    print("\n--- 7. Testing Feature (d): user_stats Train-only vs Leakage ---")
    for u_mode in ["train", "leak", "unseen_fallback"]:
        t0 = time.time()
        a1, a5, a10 = evaluate(user_stats_mode=u_mode)
        dur = round(time.time() - t0, 1)
        experiments.append(("Feature (d) user stats", f"Mode = {u_mode}", a1, a5, a10, dur))
        print(f"  user_stats mode = {u_mode:<16} | Acc@1: {a1:.4f} | Acc@5: {a5:.4f} | Acc@10: {a10:.4f} ({dur}s)")

    print("\n" + "=" * 80)
    print("PROBE RESULTS TABLE (Fixed 20,000 Test Sample, Seed 42)")
    print("Delivered Target: Acc@1 = 0.3554 | Acc@5 = 0.6401 | Acc@10 = 0.7286")
    print("=" * 80)
    print(f"{'Feature Tested':<24} | {'Candidate Variant':<26} | {'Acc@1':<8} | {'Acc@5':<8} | {'Acc@10':<8} | {'Within 1pp?':<12}")
    print("-" * 80)
    for feat, cand, a1, a5, a10, _ in experiments:
        gap1 = abs(a1 - 0.3554) * 100
        gap5 = abs(a5 - 0.6401) * 100
        within_1pp = "YES" if (gap1 <= 1.0 and gap5 <= 1.0) else f"NO (Δ1={gap1:.2f}%)"
        print(f"{feat:<24} | {cand:<26} | {a1:.4f}   | {a5:.4f}   | {a10:.4f}   | {within_1pp:<12}")
    print("=" * 80)


if __name__ == "__main__":
    main()
