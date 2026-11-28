# AI/ML Model Package Handoff & Integration Guide (v3.0 Production)

This document records the exact integration, runtime characteristics, and dataset alignment protocols for the trained 3-Way Spatial Ensemble (`v3.0`) in NextLoc.

---

## 1. Model Architecture & Artifact Layout

Artifacts are housed strictly in `ml_models/artifacts/v3_ensemble/` and loaded as an in-memory singleton via `EnsembleLocationPredictor` (`ml_models/ensemble_adapter.py`):

```text
ml_models/artifacts/v3_ensemble/
├── xgb_model.ubj           # (75 MB) Trained 34,800-tree multiclass GBDT (22 features, 600 classes)
├── gru_model.pt            # (803 KB) PyTorch state_dict sequence model (Embedding 64+16+8 -> GRU 128 -> Linear 600)
├── markov_user_tables.npz  # (1.06 MB) transition (600, 600), user_freq (2682, 600), global_pop (600,)
├── place_index.json        # place_to_idx (600), user_to_idx (2682), 22 feature specs, blend weights
├── places_meta.csv         # 600 venue records (venueId, lat, lon, category, city, train_visits)
├── results_table.csv       # Test set benchmark metrics (MostFrequent, Markov, XGB, GRU, Ensemble)
└── results_plot.png        # Delivered visual comparison curve (mirrored to frontend/public/)
```

---

## 2. Installed Host & Environment Dependencies

| Package | Installed Version | Notes |
| :--- | :--- | :--- |
| **Python** | `3.11.18` (Apple Silicon arm64) | Homebrew `/opt/homebrew/bin/python3.11` |
| **Torch** | `2.15.0` | CPU execution mode (`map_location="cpu"`) |
| **XGBoost** | `3.2.0` | `OMP_NUM_THREADS=1`, `nthread=1` for macOS stability |
| **NumPy** | `2.4.6` | Vectorized matrix operations |
| **Pandas** | `3.1.1` | Data manipulation and tabular parsing |
| **Scikit-Learn** | `1.9.1` | Evaluation metrics and split verification |
| **LibOMP** | `23.1.6` | Homebrew OpenMP runtime for macOS |

---

## 3. Pluggable Adapter & Ensembling Formula

The production adapter `EnsembleLocationPredictor` subclasses `BaseLocationPredictor` (`is_stub=False`):

1. **XGBoost Prediction ($P_{xgb}$)**: 22 engineered features evaluated across 34,800 decision trees -> vector of 600 probabilities.
2. **PyTorch GRU Prediction ($P_{gru}$)**: 10-step sequence embedding over past venue indexes, check-in hours, and days of week -> vector of 600 probabilities.
3. **Personalized Markov-User Blend ($P_{mu}$)**:
   $$P_{mu} = (1 - w_{blend}) \cdot \text{Transition}[\text{curr\_place}] + w_{blend} \cdot \text{UserFreq}[\text{user\_idx}]$$
   where $w_{blend} = 0.4$.
4. **Final 3-Way Ensemble Combination**:
   $$P_{final} = 0.2 \cdot P_{xgb} + 0.2 \cdot P_{gru} + 0.6 \cdot P_{mu}$$
   Renormalized to sum to 1.0.

---

## 4. 600-Venue Model Coverage Limit & Out-of-Vocabulary Fallback

The trained model specifically serves **600 top venues** across **New York City (300)** and **Tokyo (300)** for **2,682 users**.

- **In-Vocabulary (NYC/Tokyo)**: Standard 3-way ensemble inference executes with sub-20ms warm latency.
- **Out-of-Vocabulary (Bengaluru Synthetic Personas or New Users)**: Automatically routed to `_cold_start_fallback()`:
  - Selects top venues ranked by `train_visits` from `places_meta.csv` or `global_pop`
  - Flags prediction response with `is_cold_start: true`
  - Displays human-readable badge in the UI: `Outside model coverage (NYC/Tokyo 600 venues only)`

---

## 5. Explainability & Latency SLA Management

- **Pure Inference (`explain=False`)**: **15.10 ms p50** (easily fits within the <300ms SLA budget).
- **Exact Tree SHAP Attribution (`explain=True`)**: Evaluates native XGBoost `pred_contribs` across 34,800 trees for the top-1 predicted class. Overhead is ~209 ms.
- To prevent latency spikes, `explain` is triggered on-demand only when the client opens the **37 Feature Inspector Drawer** (`include_features: true`), preserving sub-20ms performance during rapid navigation.

---

## 6. How to Replace Model Artifacts

To deploy a retrained version:
1. Export model weights to a new directory under `ml_models/artifacts/v<version>_ensemble/`.
2. Follow the artifact naming convention (`xgb_model.ubj`, `gru_model.pt`, `markov_user_tables.npz`, `place_index.json`, `places_meta.csv`).
3. Instantiate the adapter with the new directory path: `EnsembleLocationPredictor(artifact_dir="path/to/artifacts")`.
4. Register the new version in `ModelRegistry` (`backend/app/services/model_registry.py`).
5. Execute `scripts/verify_package_loads.py` to confirm contiguous index mappings and forward pass probability sums.
