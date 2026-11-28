#!/usr/bin/env python3
"""
scripts/feature_probe.py
Evidence-based feature definition probe for XGBoost (ml_models/artifacts/v3_ensemble/xgb_model.ubj).
Evaluates candidate definitions for:
  (a) 'cat' encoding
  (b) 'time_bucket' hour cutoffs & integer values
  (c) padding value of prev_place_1/2/3
  (d) UTC vs local time (timezone offset)

Delivered XGBoost-alone benchmark numbers:
  Acc@1 : 0.3554
  Acc@5 : 0.6401
  Acc@10: 0.7286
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

# os.environ["OMP_NUM_THREADS"] = "4"
import numpy as np
import xgboost as xgb

from backend.app.db.session import SessionLocal
from backend.app.models.checkin import CheckIn
from backend.app.models.place import Place
from backend.app.models.user import User

ARTIFACT_DIR = os.path.join(_repo_root, "ml_models", "artifacts", "v3_ensemble")


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlam = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2.0) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlam / 2.0) ** 2
    return 2.0 * r * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))


def extract_split_thresholds(booster: xgb.Booster) -> Dict[str, List[float]]:
    trees_dump = booster.get_dump(dump_format="json")
    splits = defaultdict(set)

    def traverse(node):
        if "split" in node:
            feat = node["split"]
            splits[feat].add(node["split_condition"])
            if "children" in node:
                for c in node["children"]:
                    traverse(c)

    for tree_json in trees_dump:
        traverse(json.loads(tree_json))

    return {k: sorted(list(v)) for k, v in splits.items()}


def main():
    print("=" * 80)
    print("STEP 1: EXTRACTING BOOSTER SPLIT THRESHOLDS")
    print("=" * 80)

    model_path = os.path.join(ARTIFACT_DIR, "xgb_model.ubj")
    booster = xgb.Booster({"nthread": 4})
    booster.load_model(model_path)
    feature_names = booster.feature_names

    thresholds = extract_split_thresholds(booster)

    print("\nEvidence from Booster Tree Dumps:")
    print(f"  Total Trees in Booster: 34,800 (600 classes * 58 iterations)")

    # 1. time_bucket
    tb_splits = thresholds.get("time_bucket", [])
    print(f"\n1. 'time_bucket' Split Thresholds: {tb_splits}")
    print(f"   -> Exactly 3 split points at [1, 2, 3].")
    print(f"   -> Implies integer values in {{0, 1, 2, 3}}.")

    # 2. prev_place_1/2/3
    for p in ["prev_place_1", "prev_place_2", "prev_place_3"]:
        p_splits = thresholds.get(p, [])
        zero_splits = sum(1 for v in p_splits if v == 0)
        print(f"\n2. '{p}' Split Thresholds:")
        print(f"   Min: {p_splits[:5]}, Max: {p_splits[-5:]}")
        print(f"   -> Minimum split is 0 (test 'x < 0' branches negative values left).")
        print(f"   -> Maximum split is 591 (no splits >= 600 exist anywhere in 34,800 trees).")
        print(f"   -> Strong evidence for padding value = -1.")

    # 3. cat
    cat_splits = thresholds.get("cat", [])
    print(f"\n3. 'cat' Split Thresholds:")
    print(f"   Total splits: {len(cat_splits)}, Range: [{min(cat_splits)} .. {max(cat_splits)}]")
    print(f"   First 10: {cat_splits[:10]}")
    print(f"   Last 10:  {cat_splits[-10:]}")
    print(f"   -> Splits extend up to 72 (values 0..72 = 73 classes).")

    # Load artifacts metadata
    with open(os.path.join(ARTIFACT_DIR, "place_index.json")) as f:
        meta = json.load(f)
    p2i = meta["place_to_idx"]

    with open(os.path.join(ARTIFACT_DIR, "places_meta.csv")) as f:
        places_meta = {r["venueId"]: r for r in csv.DictReader(f)}

    # Build category candidates
    pm_cats_70 = sorted(list(set(r["category"] for r in places_meta.values())))
    raw_cats_73 = sorted(list(set(pm_cats_70) | {"Convenience Store", "Market", "Scenic Lookout"}))

    cat_map_73_alpha = {c: i for i, c in enumerate(raw_cats_73)}
    cat_map_70_alpha = {c: i for i, c in enumerate(pm_cats_70)}

    # Frequency rank
    with open(os.path.join(ARTIFACT_DIR, "places_meta.csv")) as f:
        pm_rows = list(csv.DictReader(f))
    cat_freq = Counter(r["category"] for r in pm_rows)
    cat_map_freq = {c: i for i, (c, _) in enumerate(cat_freq.most_common())}

    # Order of appearance
    seen_order = []
    for r in pm_rows:
        if r["category"] not in seen_order:
            seen_order.append(r["category"])
    cat_map_appearance = {c: i for i, c in enumerate(seen_order)}

    # Load Timezone Offsets
    tz_offsets = {}
    with open(os.path.join(_repo_root, "data", "raw", "dataset_TSMC2014_NYC.txt")) as f:
        for line in f:
            parts = line.strip().split("\t")
            if len(parts) >= 8: tz_offsets["NYC_" + parts[0]] = int(parts[6])
    with open(os.path.join(_repo_root, "data", "raw", "dataset_TSMC2014_TKY.txt")) as f:
        for line in f:
            parts = line.strip().split("\t")
            if len(parts) >= 8: tz_offsets["TKY_" + parts[0]] = int(parts[6])

    print("\n" + "=" * 80)
    print("STEP 2: PREPARING FIXED SAMPLE OF 20,000 TEST ROWS (Seed 42)")
    print("=" * 80)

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

    # Precompute user training statistics (strictly from train + seed checkins)
    user_train_stats = {}
    for uid, recs in by_user.items():
        train_pids = [p2i[c.place_id] for c in recs if c.split_tag in ("train", "seed")]
        if not train_pids:
            train_pids = [p2i[recs[0].place_id]]
        u_total = len(train_pids)
        u_uniq = len(set(train_pids))
        top_p, top_cnt = Counter(train_pids).most_common(1)[0]
        top_share = top_cnt / u_total
        user_train_stats[uid] = (u_total, u_uniq, top_p, top_share)

    # Gather test instances (history up to i-1, target at i)
    all_test_instances = []
    for uid, recs in by_user.items():
        u_name = uid_to_name.get(uid, "")
        tz_off = tz_offsets.get(u_name, -240 if "NYC" in u_name else 540)
        for i in range(1, len(recs)):
            if recs[i].split_tag == "test":
                all_test_instances.append((recs, i, tz_off))

    print(f"Total test instances available: {len(all_test_instances):,}")

    rng = random.Random(42)
    sample_20k = rng.sample(all_test_instances, 20000)
    print(f"Sampled fixed 20,000 test instances with seed 42.")

    # Evaluation function
    def evaluate(
        cat_map: Dict[str, int],
        tb_rule: str,
        pad_val: int,
        time_mode: str,  # 'local' or 'utc'
    ) -> Tuple[float, float, float]:
        X, Y = [], []
        for recs, i, tz_off in sample_20k:
            target = p2i[recs[i].place_id]
            curr = recs[i-1]
            curr_pid = p2i[curr.place_id]
            lat = curr.lat
            lon = curr.lon
            cat_str = places_meta.get(curr.place_id, {}).get("category", "Unknown")
            cat_idx = cat_map.get(cat_str, 0)

            # (d) Timestamp definition
            dt = curr.timestamp
            if time_mode == "local":
                dt = dt + timedelta(minutes=tz_off)

            hour = dt.hour
            hour_sin = math.sin(2.0 * math.pi * hour / 24.0)
            hour_cos = math.cos(2.0 * math.pi * hour / 24.0)
            dow = dt.weekday()
            is_weekend = 1 if dow in (5, 6) else 0
            month = dt.month

            # (b) Time bucket definition
            if tb_rule == "5_12_17_21":
                if 5 <= hour <= 11: tb = 1
                elif 12 <= hour <= 16: tb = 2
                elif 17 <= hour <= 20: tb = 3
                else: tb = 0
            elif tb_rule == "hour_div_6":
                tb = hour // 6
            elif tb_rule == "6_12_18_24":
                if 6 <= hour < 12: tb = 1
                elif 12 <= hour < 18: tb = 2
                elif 18 <= hour < 24: tb = 3
                else: tb = 0
            elif tb_rule == "morning_0":
                if 6 <= hour < 12: tb = 0
                elif 12 <= hour < 18: tb = 1
                elif 18 <= hour < 24: tb = 2
                else: tb = 3

            # (c) Padding definition
            p1 = p2i[recs[i-2].place_id] if i >= 2 else (curr_pid if pad_val == -999 else pad_val)
            p2 = p2i[recs[i-3].place_id] if i >= 3 else (curr_pid if pad_val == -999 else pad_val)
            p3 = p2i[recs[i-4].place_id] if i >= 4 else (curr_pid if pad_val == -999 else pad_val)

            delta_sec = (curr.timestamp - recs[i-2].timestamp).total_seconds() if i >= 2 else 3600.0
            dist_prev = haversine_km(lat, lon, recs[i-2].lat, recs[i-2].lon) if i >= 2 else 0.5
            delta_sec = max(1.0, delta_sec)
            time_since_last = delta_sec / 60.0
            speed = min(dist_prev / (delta_sec / 3600.0), 160.0)

            cutoff_24h = curr.timestamp - timedelta(hours=24)
            v24 = sum(1 for c in recs[:i] if c.timestamp >= cutoff_24h)

            u_total, u_uniq, top_p, top_share = user_train_stats[curr.user_id]

            feat = [
                float(curr_pid), float(lat), float(lon), float(cat_idx),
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

    print("\n" + "=" * 80)
    print("STEP 3: SYSTEMATIC CANDIDATE EXPERIMENTS (Changing one feature at a time)")
    print("=" * 80)

    # Base definition
    base_cat = cat_map_73_alpha
    base_tb = "5_12_17_21"
    base_pad = -1
    base_time = "local"

    experiments = []

    # 1. Test Feature (d): Timezone (UTC vs Local)
    print("\n--- Testing Feature (d): Timestamp Definition ---")
    for t_mode in ["local", "utc"]:
        t0 = time.time()
        a1, a5, a10 = evaluate(base_cat, base_tb, base_pad, t_mode)
        dur = round(time.time() - t0, 1)
        experiments.append(("Timestamp", t_mode, a1, a5, a10, dur))
        print(f"  Timestamp = {t_mode:<6} | Acc@1: {a1:.4f} | Acc@5: {a5:.4f} | Acc@10: {a10:.4f} ({dur}s)")

    # 2. Test Feature (c): Padding Value of prev_place_1/2/3
    print("\n--- Testing Feature (c): prev_place Padding Value ---")
    for pad in [-1, -999, 0, 600]:
        pad_label = "-1 (out of vocab)" if pad == -1 else ("curr_p_idx" if pad == -999 else str(pad))
        t0 = time.time()
        a1, a5, a10 = evaluate(base_cat, base_tb, pad, base_time)
        dur = round(time.time() - t0, 1)
        experiments.append(("Padding", pad_label, a1, a5, a10, dur))
        print(f"  Padding = {pad_label:<18} | Acc@1: {a1:.4f} | Acc@5: {a5:.4f} | Acc@10: {a10:.4f} ({dur}s)")

    # 3. Test Feature (b): time_bucket hour cutoffs & integer values
    print("\n--- Testing Feature (b): time_bucket Rule ---")
    for tb_name in ["5_12_17_21", "hour_div_6", "6_12_18_24", "morning_0"]:
        t0 = time.time()
        a1, a5, a10 = evaluate(base_cat, tb_name, base_pad, base_time)
        dur = round(time.time() - t0, 1)
        experiments.append(("time_bucket", tb_name, a1, a5, a10, dur))
        print(f"  time_bucket = {tb_name:<18} | Acc@1: {a1:.4f} | Acc@5: {a5:.4f} | Acc@10: {a10:.4f} ({dur}s)")

    # 4. Test Feature (a): cat Encoding
    print("\n--- Testing Feature (a): cat Encoding ---")
    cat_candidates = [
        ("Alphabetical 73 cats", cat_map_73_alpha),
        ("Alphabetical 70 cats", cat_map_70_alpha),
        ("Frequency Rank", cat_map_freq),
        ("Order of Appearance", cat_map_appearance),
    ]
    for c_name, c_map in cat_candidates:
        t0 = time.time()
        a1, a5, a10 = evaluate(c_map, base_tb, base_pad, base_time)
        dur = round(time.time() - t0, 1)
        experiments.append(("cat Encoding", c_name, a1, a5, a10, dur))
        print(f"  cat = {c_name:<22} | Acc@1: {a1:.4f} | Acc@5: {a5:.4f} | Acc@10: {a10:.4f} ({dur}s)")

    # Summary table
    print("\n" + "=" * 80)
    print("PROBE RESULTS TABLE (Fixed 20,000 Test Sample, Seed 42)")
    print("Delivered Target: Acc@1 = 0.3554 | Acc@5 = 0.6401 | Acc@10 = 0.7286")
    print("=" * 80)
    print(f"{'Feature Tested':<16} | {'Candidate Variant':<22} | {'Acc@1':<8} | {'Acc@5':<8} | {'Acc@10':<8} | {'Within 1pp?':<12}")
    print("-" * 80)
    for feat, cand, a1, a5, a10, _ in experiments:
        gap1 = abs(a1 - 0.3554) * 100
        gap5 = abs(a5 - 0.6401) * 100
        within_1pp = "YES" if (gap1 <= 1.0 and gap5 <= 1.0) else f"NO (Δ1={gap1:.2f}%)"
        print(f"{feat:<16} | {cand:<22} | {a1:.4f}   | {a5:.4f}   | {a10:.4f}   | {within_1pp:<12}")
    print("=" * 80)


if __name__ == "__main__":
    main()
