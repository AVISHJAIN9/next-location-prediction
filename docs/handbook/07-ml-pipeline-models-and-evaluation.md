---
id: ml-pipeline
title: ML Pipeline, Ensemble Architecture & Evaluation
sidebar_position: 7
---

# 07 — ML Pipeline, Models & Evaluation

## Pluggable Model Registry & Adapter Contract

All inference engines subclass `BaseLocationPredictor` in [ml_models/adapter.py](../../ml_models/adapter.py) and are managed at runtime by the singleton `ModelRegistry` in [model_registry.py](../../backend/app/services/model_registry.py):

| Version | Class | Location | Mechanism |
| :--- | :--- | :--- | :--- |
| **`v3.0` (Active Default)** | `EnsembleLocationPredictor` | [ensemble_adapter.py](../../ml_models/ensemble_adapter.py) | 0.20 XGBoost + 0.20 PyTorch `LocationGRU` + 0.60 Markov-User blend over 600 POIs |
| **`v2.0` (Baseline)** | `EnsembleRoutineAdapter` | [adapter.py](../../ml_models/adapter.py) | Markov + time-bucket routine, rain/indoor weather, and weekend weights |
| **`v1.0` (Baseline)** | `StatisticalMarkovAdapter` | [adapter.py](../../ml_models/adapter.py) | Personal/global transitions + hour/dow priors + inverse distance + popularity |
| **`cold_start`** | `cold_start_predict` | [model_registry.py](../../backend/app/services/model_registry.py) | City-aware (`NYC` / `TKY` / global) popularity fallback weighted by proximity |

## `v3.0` 3-Way Ensemble Architecture

```mermaid
flowchart TD
    In["Context + History Check-ins"] --> Ext["V3FeatureExtractor (ml_models/features_v3.py)"]
    Ext -->|"22 tabular features"| XGB["XGBoost Booster (xgb_model.ubj, weight 0.20)"]
    Ext -->|"10-step place/hour/dow tensors"| GRU["PyTorch LocationGRU (gru_model.pt, weight 0.20)"]
    In -->|"user_idx & curr_place_idx"| MK["Markov-User Tables (markov_user_tables.npz, weight 0.60)"]
    XGB --> Blend["Weighted Sum + Normalize (600 POIs)"]
    GRU --> Blend
    MK --> Blend
    Blend --> TopK["Top-K Ranked Places + TreeSHAP (when explain=True)"]
```

- **Artifacts (`ml_models/artifacts/v3_ensemble/`):**
  - `xgb_model.ubj` (~72 MB, tracked via Git LFS in [.gitattributes](../../.gitattributes))
  - `gru_model.pt` (~785 KB, PyTorch `LocationGRU` state dict)
  - `markov_user_tables.npz` (~1.0 MB, `transition` 600x600, `user_freq` 2682x600, `global_pop` 600)
  - `place_index.json` & `places_meta.csv` (600 NYC/Tokyo Foursquare venues & 2,682 users)
- **Feature Engineering:** [feature_builder.py](../../backend/app/services/feature_builder.py) builds 30 contextual/user/holiday (`IN-KA`)/weather features + 7 per-candidate transition/prior features (`37` total). `V3FeatureExtractor` ([features_v3.py](../../ml_models/features_v3.py)) maps trajectories into the exact 22 XGBoost features (`FEATURE_NAMES`, 73 alphabetical Foursquare categories) and 10-step GRU sequences.
- **Explainability:** When `include_features=True`, `EnsembleLocationPredictor._compute_explanations` runs `xgb.Booster.predict(dmat, pred_contribs=True)` for the top-1 class and returns the top-8 SHAP attributions (reused across ranked rows; per-candidate attribution is tracked in [#26](https://github.com/AVISHJAIN9/next-location-prediction/issues/26)).
- **Out-of-Vocabulary Behavior:** Because `v3.0` covers 600 NYC/Tokyo venues, Bengaluru demo users (`user_id` 1–5) fall back to `_cold_start_fallback` unless `v1.0`/`v2.0` is selected (personalized fallback routing is tracked in [#35](https://github.com/AVISHJAIN9/next-location-prediction/issues/35)).

## Drift Monitoring & Offline Evaluation

- **Statistical Drift ([drift_monitor.py](../../backend/app/services/drift_monitor.py)):** Computes hour-of-day Population Stability Index (`PSI`), category Total Variation Distance (`TVD`), unseen venue rate, and inter-visit step distance deltas comparing recent check-ins against cached `train`-split baselines (`global`, `NYC`, `TKY`).
- **Evaluation & Analysis Scripts:**
  - [scripts/verify_model_accuracy.py](../../scripts/verify_model_accuracy.py) evaluates `EnsembleLocationPredictor` across the held-out `test` split (Acc@1, Acc@5, Acc@10, MRR, latency).
  - [scripts/build_analysis.py](../../scripts/build_analysis.py) generates empirical A1–A12 JSON payloads used by `report/` and `slides/`.
  - **Training Scripts:** External Kaggle handoff was used to produce `xgb_model.ubj` and `gru_model.pt`; adding reproducible in-repo training scripts is tracked in [#36](https://github.com/AVISHJAIN9/next-location-prediction/issues/36).

Next: [08 — Frontend Architecture, Pages & 3D Map Engine](08-frontend-architecture-and-ui-guide.md)
