#!/usr/bin/env python3
"""
scripts/profile_v3_performance.py
Profiles v3.0 Ensemble inference:
  - Cold load time from disk
  - Memory usage before vs after
  - 100 warm calls benchmark for pure inference (p50, p90, p95, max)
  - Measured attribution overhead for explain=True
"""
import os
import resource
import sys
import time
import numpy as np

# Ensure repo root is on path
_repo_root = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if _repo_root not in sys.path:
    sys.path.insert(0, _repo_root)


def get_mem_mb():
    usage = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
    return usage / (1024.0 * 1024.0)


def profile():
    mem_before_mb = get_mem_mb()
    print(f"Process Memory BEFORE loading: {mem_before_mb:.2f} MB")

    t0 = time.perf_counter()
    from ml_models.ensemble_adapter import EnsembleLocationPredictor
    predictor = EnsembleLocationPredictor()
    cold_load_sec = time.perf_counter() - t0
    cold_load_ms = cold_load_sec * 1000.0

    mem_after_mb = get_mem_mb()
    mem_delta_mb = mem_after_mb - mem_before_mb
    print(f"Cold model load time: {cold_load_ms:.2f} ms ({cold_load_sec:.3f} s)")
    print(f"Process Memory AFTER loading: {mem_after_mb:.2f} MB (Delta: +{mem_delta_mb:.2f} MB)")

    ctx = {
        "user_id": "NYC_10",
        "city": "NYC",
        "current_place_id": "3fd66200f964a52035e41ee3",
        "current_lat": 40.731698,
        "current_lon": -73.989226,
        "category": "Music Venue",
        "timestamp": "2026-11-28T18:00:00Z",
    }

    # Warmup
    for _ in range(5):
        predictor.predict(ctx, {}, {}, top_k=5, explain=False)

    # 100 calls pure inference (production default)
    latencies_pure = []
    for _ in range(100):
        t_start = time.perf_counter()
        predictor.predict(ctx, {}, {}, top_k=5, explain=False)
        latencies_pure.append((time.perf_counter() - t_start) * 1000.0)

    # 10 calls with full tree SHAP explanations
    latencies_explain = []
    for _ in range(10):
        t_start = time.perf_counter()
        predictor.predict(ctx, {}, {}, top_k=5, explain=True)
        latencies_explain.append((time.perf_counter() - t_start) * 1000.0)

    def stats(arr):
        return {
            "mean": np.mean(arr),
            "p50": np.percentile(arr, 50),
            "p90": np.percentile(arr, 90),
            "p95": np.percentile(arr, 95),
            "max": np.max(arr),
        }

    s_pure = stats(latencies_pure)
    s_explain = stats(latencies_explain)

    print("\n" + "=" * 60)
    print("V3.0 PERFORMANCE BENCHMARK PROFILE")
    print("=" * 60)
    print(f"Cold Load: {cold_load_ms:.2f} ms | Memory RSS: {mem_after_mb:.2f} MB (+{mem_delta_mb:.2f} MB)")
    print("\n[1] Production Pure Inference (explain=False, 100 calls):")
    print(f"    p50:  {s_pure['p50']:.2f} ms")
    print(f"    p90:  {s_pure['p90']:.2f} ms")
    print(f"    p95:  {s_pure['p95']:.2f} ms  (SLA Budget: < 300 ms)")
    print(f"    max:  {s_pure['max']:.2f} ms")
    print(f"    mean: {s_pure['mean']:.2f} ms")

    print("\n[2] On-Demand Explainability (explain=True):")
    print(f"    p50:  {s_explain['p50']:.2f} ms")
    print(f"    p95:  {s_explain['p95']:.2f} ms")
    print(f"    Attribution overhead: +{s_explain['p50'] - s_pure['p50']:.2f} ms (34,800 decision trees)")

    assert s_pure["p95"] < 300.0, f"p95 exceeded SLA budget: {s_pure['p95']} ms"
    print("\n>>> SLA STATUS: PASS (warm p95 is well within <300ms budget) <<<")
    print("=" * 60)


if __name__ == "__main__":
    profile()
