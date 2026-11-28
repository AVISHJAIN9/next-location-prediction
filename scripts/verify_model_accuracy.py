#!/usr/bin/env python3
"""
scripts/verify_model_accuracy.py
Evaluates accuracy across the full 24,444-row Foursquare test split
through the production model pipeline for all 7 model configurations:
  1. MostFrequent
  2. Markov-1
  3. Markov+User
  4. XGBoost
  5. GRU
  6. Ens(XGB+GRU)
  7. Ens(+Markov+User) [Final 3-way Production Ensemble]

Verifies Acc@1, Acc@5, Acc@10 within 1.0 pp (0.0100) and MRR within 0.0100
against delivered benchmark metrics in ml_models/artifacts/v3_ensemble/results_table.csv.
"""
from collections import Counter, defaultdict
import csv
from datetime import datetime, timedelta
import json
import math
import os
import sys
import time
from typing import Dict, List, Optional, Tuple

_repo_root = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if _repo_root not in sys.path:
    sys.path.insert(0, _repo_root)

import numpy as np
import torch
import xgboost as xgb

from backend.app.db.session import SessionLocal
from backend.app.models.checkin import CheckIn
from backend.app.models.user import User
from ml_models.ensemble_adapter import EnsembleLocationPredictor, LocationGRU
from ml_models.features_v3 import V3FeatureExtractor

ARTIFACT_DIR = os.path.join(_repo_root, "ml_models", "artifacts", "v3_ensemble")

DELIVERED_METRICS = {
    "MostFrequent": {"Acc@1": 0.3204, "Acc@5": 0.6535, "Acc@10": 0.7509, "MRR": 0.4675},
    "Markov-1": {"Acc@1": 0.2651, "Acc@5": 0.5111, "Acc@10": 0.6126, "MRR": 0.3816},
    "Markov+User": {"Acc@1": 0.3315, "Acc@5": 0.6812, "Acc@10": 0.7780, "MRR": 0.4868},
    "XGBoost": {"Acc@1": 0.3554, "Acc@5": 0.6401, "Acc@10": 0.7286, "MRR": 0.4861},
    "GRU": {"Acc@1": 0.3438, "Acc@5": 0.6426, "Acc@10": 0.7349, "MRR": 0.4810},
    "Ens(XGB+GRU)": {"Acc@1": 0.3706, "Acc@5": 0.6690, "Acc@10": 0.7572, "MRR": 0.5058},
    "Ens(+Markov+User)": {"Acc@1": 0.3681, "Acc@5": 0.6935, "Acc@10": 0.7905, "MRR": 0.5135},
}


def compute_ranking_metrics(probs: np.ndarray, targets: np.ndarray) -> Tuple[float, float, float, float]:
    """Computes Acc@1, Acc@5, Acc@10, and MRR vectorized."""
    n = len(targets)
    top1 = np.mean([targets[i] == np.argmax(probs[i]) for i in range(n)])
    top5 = np.mean([targets[i] in np.argsort(probs[i])[-5:] for i in range(n)])
    top10 = np.mean([targets[i] in np.argsort(probs[i])[-10:] for i in range(n)])
    ranks = [np.where(np.argsort(probs[i])[::-1] == targets[i])[0][0] + 1 for i in range(n)]
    mrr = np.mean(1.0 / np.array(ranks))
    return float(top1), float(top5), float(top10), float(mrr)


def load_dataset_and_metadata():
    with open(os.path.join(ARTIFACT_DIR, "place_index.json"), "r") as f:
        meta = json.load(f)
    p2i = meta["place_to_idx"]
    u2i = meta["user_to_idx"]

    npz = np.load(os.path.join(ARTIFACT_DIR, "markov_user_tables.npz"))
    transition = npz["transition"]
    user_freq = npz["user_freq"]
    global_pop = npz["global_pop"]

    booster = xgb.Booster({"nthread": 4})
    booster.load_model(os.path.join(ARTIFACT_DIR, "xgb_model.ubj"))

    gru_pkg = torch.load(os.path.join(ARTIFACT_DIR, "gru_model.pt"), map_location="cpu")
    gru_model = LocationGRU(P=gru_pkg["P"], seq_len=gru_pkg["seq_len"], pad_ids=gru_pkg["pad_ids"])
    gru_model.load_state_dict(gru_pkg["state_dict"])
    gru_model.eval()

    with open(os.path.join(ARTIFACT_DIR, "places_meta.csv"), "r") as f:
        pm_rows = list(csv.DictReader(f))
    places_meta = {r["venueId"]: r for r in pm_rows}
    places_by_idx = {int(r["place"]): r for r in pm_rows}

    extractor = V3FeatureExtractor(p2i, places_by_idx)

    # Timezone offsets
    tz_offsets = {}
    with open(os.path.join(_repo_root, "data", "raw", "dataset_TSMC2014_NYC.txt")) as f:
        for line in f:
            p = line.strip().split("\t")
            if len(p) >= 8: tz_offsets["NYC_" + p[0]] = int(p[6])
    with open(os.path.join(_repo_root, "data", "raw", "dataset_TSMC2014_TKY.txt")) as f:
        for line in f:
            p = line.strip().split("\t")
            if len(p) >= 8: tz_offsets["TKY_" + p[0]] = int(p[6])

    # Query DB
    db = SessionLocal()
    users = {u.id: u.name for u in db.query(User).filter(User.id >= 10).all()}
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

    # Precompute train stats per user
    user_train_stats = {}
    for uid, recs in by_user.items():
        train_pids = [p2i[c.place_id] for c in recs if c.split_tag in ("train", "seed")]
        if not train_pids:
            train_pids = [p2i[recs[0].place_id]]
        u_tot = len(train_pids)
        u_uniq = len(set(train_pids))
        tp, tc = Counter(train_pids).most_common(1)[0]
        user_train_stats[uid] = (u_tot, u_uniq, tp, tc / u_tot)

    return {
        "p2i": p2i,
        "u2i": u2i,
        "meta": meta,
        "transition": transition,
        "user_freq": user_freq,
        "global_pop": global_pop,
        "booster": booster,
        "gru_model": gru_model,
        "places_meta": places_meta,
        "places_by_idx": places_by_idx,
        "extractor": extractor,
        "tz_offsets": tz_offsets,
        "users": users,
        "by_user": by_user,
        "user_train_stats": user_train_stats,
    }


def run_evaluation(sample_limit: Optional[int] = None, seed: int = 42, tolerance_pp: float = 1.0, tolerance_mrr: float = 0.0100):
    t0 = time.time()
    ctx = load_dataset_and_metadata()

    # Extract all test instances
    test_items = []
    for uid, recs in ctx["by_user"].items():
        u_name = ctx["users"][uid]
        tz_off = ctx["tz_offsets"].get(u_name, -240 if "NYC" in u_name else 540)
        for i in range(1, len(recs)):
            if recs[i].split_tag == "test":
                test_items.append((recs, i, tz_off, u_name))

    total_test = len(test_items)
    print(f"Total test instances available in database: {total_test:,}")

    if sample_limit is not None and sample_limit < total_test:
        import random
        rng = random.Random(seed)
        test_items = rng.sample(test_items, sample_limit)
        print(f"Evaluating on fixed sample of {len(test_items):,} instances (seed {seed})...")
    else:
        print(f"Evaluating on FULL {len(test_items):,} test instances...")

    # Build features through production extractor
    X_xgb, seq_p, seq_h, seq_d, targets, curr_places, user_indices = [], [], [], [], [], [], []
    for recs, i, tz_off, u_name in test_items:
        curr = recs[i-1]
        target_pid = ctx["p2i"][recs[i].place_id]
        curr_pid = ctx["p2i"][curr.place_id]
        u_idx = ctx["u2i"][u_name]

        u_tot, u_uniq, tp, ts = ctx["user_train_stats"][curr.user_id]
        u_stats = {
            "total_visits": u_tot,
            "unique_places": u_uniq,
            "top_place_idx": tp,
            "top_place_share": ts,
            "tz_offset_minutes": tz_off,
        }
        curr_dict = {
            "place_id": curr.place_id,
            "lat": curr.lat,
            "lon": curr.lon,
            "category": ctx["places_meta"].get(curr.place_id, {}).get("category", "Unknown"),
            "timestamp": curr.timestamp,
            "tz_offset_minutes": tz_off,
        }
        hist_dicts = [
            {"place_id": c.place_id, "timestamp": c.timestamp, "lat": c.lat, "lon": c.lon}
            for c in recs[:i-1]
        ]
        fvec, (gp, gh, gd) = ctx["extractor"].build_features(hist_dicts, curr_dict, u_stats)

        X_xgb.append(fvec)
        seq_p.append(gp)
        seq_h.append(gh)
        seq_d.append(gd)
        targets.append(target_pid)
        curr_places.append(curr_pid)
        user_indices.append(u_idx)

    Y = np.array(targets)
    curr_places = np.array(curr_places)
    user_indices = np.array(user_indices)

    # 1. XGBoost inference
    dmat = xgb.DMatrix(np.array(X_xgb, dtype=np.float32), feature_names=ctx["meta"]["features"])
    p_xgb = ctx["booster"].predict(dmat)

    # 2. GRU inference (batched)
    all_gru = []
    with torch.no_grad():
        for b in range(0, len(seq_p), 4096):
            bp = torch.tensor(np.array(seq_p[b:b+4096]))
            bh = torch.tensor(np.array(seq_h[b:b+4096]))
            bd = torch.tensor(np.array(seq_d[b:b+4096]))
            logits = ctx["gru_model"](bp, bh, bd)
            all_gru.append(torch.softmax(logits, dim=-1).numpy())
    p_gru = np.vstack(all_gru)

    # 3. Baselines & Ensemble combinations
    p_markov = ctx["transition"][curr_places]
    p_user = ctx["user_freq"][user_indices]
    p_mu = 0.4 * p_markov + 0.6 * p_user
    p_xgb_gru = 0.5 * p_xgb + 0.5 * p_gru
    p_ens = 0.2 * p_xgb + 0.2 * p_gru + 0.6 * p_mu

    model_probs = {
        "MostFrequent": p_user,
        "Markov-1": p_markov,
        "Markov+User": p_mu,
        "XGBoost": p_xgb,
        "GRU": p_gru,
        "Ens(XGB+GRU)": p_xgb_gru,
        "Ens(+Markov+User)": p_ens,
    }

    elapsed = time.time() - t0
    print(f"\nCompleted inference & feature extraction in {elapsed:.1f}s\n")

    results_table = []
    all_pass = True

    header = f"{'Model':<18} | {'Acc@1 (Del/Meas/Diff)':<24} | {'Acc@5 (Del/Meas/Diff)':<24} | {'Acc@10 (Del/Meas/Diff)':<24} | {'MRR (Del/Meas/Diff)':<22} | Status"
    separator = "-" * len(header)
    print(header)
    print(separator)

    for name, P in model_probs.items():
        a1, a5, a10, mrr = compute_ranking_metrics(P, Y)
        deliv = DELIVERED_METRICS[name]
        d1, d5, d10, dm = deliv["Acc@1"], deliv["Acc@5"], deliv["Acc@10"], deliv["MRR"]

        diff1 = (a1 - d1) * 100
        diff5 = (a5 - d5) * 100
        diff10 = (a10 - d10) * 100
        diffm = mrr - dm

        ok = (
            abs(diff1) <= tolerance_pp
            and abs(diff5) <= tolerance_pp
            and abs(diff10) <= tolerance_pp
            and abs(diffm) <= tolerance_mrr
        )
        if not ok:
            all_pass = False

        status = "PASS" if ok else "FAIL"

        s1 = f"{d1:.4f}/{a1:.4f} ({diff1:+.2f}%)"
        s5 = f"{d5:.4f}/{a5:.4f} ({diff5:+.2f}%)"
        s10 = f"{d10:.4f}/{a10:.4f} ({diff10:+.2f}%)"
        sm = f"{dm:.4f}/{mrr:.4f} ({diffm:+.4f})"

        print(f"{name:<18} | {s1:<24} | {s5:<24} | {s10:<24} | {sm:<22} | {status}")
        results_table.append({
            "model": name,
            "measured": {"Acc@1": a1, "Acc@5": a5, "Acc@10": a10, "MRR": mrr},
            "delivered": deliv,
            "status": status,
        })

    print(separator)
    print(f"Overall Test Split Evaluation Status: {'PASS - ALL METRICS VERIFIED' if all_pass else 'FAIL - THRESHOLD EXCEEDED'}\n")
    return all_pass, results_table, elapsed


if __name__ == "__main__":
    passed, _, _ = run_evaluation()
    sys.exit(0 if passed else 1)
