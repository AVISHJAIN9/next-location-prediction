# NextLoc: Context-Aware Next-Location Prediction & Spatial Intelligence System

> **In one sentence:** NextLoc predicts a user's next venue among 600 New York City and Tokyo POIs with **36.56% Acc@1**, **69.28% Acc@5**, **79.01% Acc@10**, and **0.5118 MRR** `[measured by us]` inside a self-contained FastAPI, SQLite, and React/MapLibre localhost workbench running in **16.60 ms** median latency without SHAP `[measured by us]`.

## Executive Summary & TL;DR

**NextLoc** combines three complementary predictors—a 34,800-tree gradient-boosted tabular model (`XGBoost`), a 200,040-parameter recurrent sequence network (`LocationGRU`), and a blended transition-and-habit matrix (`Markov+User`)—under a fixed convex blend `[0.2, 0.2, 0.6]` over a shared 600-venue target vocabulary (`place_index.json`). Rather than serving notebook prototypes through mock JSON, the backend reconstructs all 22 inference features identically from local SQLite check-in history, computes probabilistic rankings via PyTorch and XGBoost in Python, triggers TreeSHAP explanations on demand (`209.37 ms` median overhead `[measured by us]`), and surfaces interactive spatial analytics across seven React routes and four operational dashboard views.

| Claim ID | Metric / Property | Value Measured Here | Training Notebook | Source & Badge |
| :--- | :--- | :--- | :--- | :--- |
| C1 | Curated Check-ins / Users / Places | **231,796** / **2,682** / **600** | Same schema (`place_index.json`) | SQLite `check_ins` `[measured by us]` |
| C2 | Full Test Split Final Ensemble | **0.3656** Acc@1 · **0.6928** Acc@5 · **0.7901** Acc@10 · **0.5118** MRR | 0.3681 · 0.6935 · 0.7905 · 0.5135 | `scripts/build_analysis.py` (`N=24,444`) `[measured by us]` |
| C3 | Ensemble Lift Over Best Single Baseline | **+3.40 pp Acc@1**, **+1.13 pp Acc@5**, **+1.18 pp Acc@10** vs `Markov+User` | +3.66 pp / +1.23 pp / +1.25 pp | Direct comparison on `N=24,444` `[measured by us]` |
| C4 | End-to-End Inference Latency (Warm, No SHAP) | **16.60 ms** p50 · **17.17 ms** p95 (`417.29 ms` cold load) | — | 100 warm `/predict` runs `[measured by us]` |
| C5 | Probability Calibration (Test Split) | **0.0562 ECE** (mean top-1 confidence `0.3100` vs acc `0.3656`) | — | 10-bin reliability (`N=24,444`) `[measured by us]` |

![End-to-End NextLoc Data, ML & Localhost Serving Pipeline](fig:diag-end-to-end)

### Key takeaways

- **Closed-set multi-city scope:** NextLoc covers **300 NYC venues** and **300 Tokyo venues** extracted from **801,131 raw Foursquare TSMC2014 check-ins** `[measured by us]`; out-of-coverage users (such as demo accounts seeded in Bengaluru) automatically fall back to city/global popularity rankings with a visible `COLD START` badge rather than emitting spurious predictions.
- **Forensic feature parity:** Recovering exact local-time cutoffs (`hour`, `dow`, `month`, `time_bucket`), alphabetical 73-slot category indices, and `600`-token prefix padding aligned live backend feature generation with the saved `xgb_model.ubj` booster across all 24,444 test rows `[measured by us]`.
- **Top-1 vs Top-5 division of labor:** `XGBoost` achieves stronger solo `Acc@1` (**35.00%**) than `Markov+User` (**33.16%**), whereas `Markov+User` reaches much stronger `Acc@5` (**68.15%** vs **63.59%**) `[measured by us]`; weighting `[0.2, 0.2, 0.6]` captures both short-head sharpness and long-tail candidate recall.
- **Zero cloud runtime dependencies:** The application runs offline on `127.0.0.1` (`8000` FastAPI, `5173` Vite/React, `data/nextloc.db` SQLite WAL) alongside verified single-file documentation and presentation portals.

### What could go wrong

- **Open-world requests outside 600 venues:** Any venue outside `ml_models/artifacts/v3_ensemble/place_index.json` cannot appear in logits; new check-ins to unknown coordinates drop to cold-start popularity fallback unless the model and vocabulary are retrained.
- **Brand-new destination exploration:** On the **3,924** test transitions (`16.05%`) where a user visits a venue absent from their training history, ensemble accuracy falls to **0.51% Acc@1** and **5.56% Acc@5** `[measured by us]`.
- **SHAP latency budget:** TreeSHAP over 34,800 trees adds **209.37 ms** p50 (`233.85 ms` p95), pushing total inference near **225.96 ms** p50 / **253.06 ms** p95 `[measured by us]`, so batch and leaderboard calls must keep SHAP disabled.

### Evidence

- Full test accuracy reproduction (`24,444` rows): `backend/.venv/bin/python scripts/verify_model_accuracy.py` → `docs/evidence/verify_model_accuracy.txt` (`41.0 s`, PASS across all 7 models) `[measured by us]`.
- Empirical benchmark & telemetry JSON store: `report/src/data/a01_dataset_profile.json` through `a12_model_facts.json` produced by `scripts/build_analysis.py` `[measured by us]`.
- Master audited ledger: `docs/CLAIM_LEDGER.md` and notebook baseline `ml_models/artifacts/v3_ensemble/results_table.csv` `[reported by notebook]`.
