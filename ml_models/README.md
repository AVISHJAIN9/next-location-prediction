# Machine Learning Model Repository & Pluggable Adapter Guide

This directory houses the versioned machine learning artifacts, candidate vocabulary mappings, and the pluggable model adapter interface for the **Next Location Prediction** engine.

---

## 1. Architecture: In-Process Pluggable Adapter Contract

All prediction engines (whether local statistical baselines, XGBoost/LightGBM tree models, or deep recurrent PyTorch/ONNX sequence networks) subclass the abstract base class in `ml_models/adapter.py`:

```python
from abc import ABC, abstractmethod
from typing import Any, Dict, List

class BaseLocationPredictor(ABC):
    model_name: str
    model_version: str

    @abstractmethod
    def predict(
        self,
        context_features: Dict[str, Any],
        candidate_features: Dict[str, Dict[str, Any]],
        places_map: Dict[str, Any],
        top_k: int = 5,
    ) -> List[Dict[str, Any]]:
        """
        Input:
          context_features: 30 context/temporal/user features
          candidate_features: dict[place_id, 7 candidate features]
          places_map: dict[place_id, Place ORM or dataclass]
          top_k: number of candidate places to return (default 5)

        Output:
          Ranked list of dicts with:
          {
            "place_id": str,
            "name": str,
            "category": str,
            "lat": float,
            "lon": float,
            "h3_cell": str,
            "prob": float,            # Softmax calibrated probability (0.0 to 1.0)
            "distance_km": float,      # Haversine distance in km from current location
            "explanations": [          # Top 4 SHAP-style explainability attributions
              {"feature": str, "value": Any, "impact": float, "label": str}
            ]
          }
        """
        pass
```

---

## 2. Model Versions

1. **EnsembleLocationPredictor (`v3.0` - Active Default Production Model)**:
   - **Artifact Directory**: `ml_models/artifacts/v3_ensemble/`
   - **Ensemble Weights**: 20% XGBoost GBDT (`xgb_model.ubj`, 75MB), 20% PyTorch GRU (`gru_model.pt`), 60% Personalized Markov-User Blend (`markov_user_tables.npz`, blend weight $w=0.4$).
   - **Coverage Vocabulary**: 600 venues (300 NYC, 300 Tokyo) across 2,682 users.
   - **Out-of-Vocabulary Handling**: Graceful popularity fallback with `is_cold_start=True` and clear UI badge.
   - **Dependencies**: `torch==2.15.0`, `xgboost==3.2.0`, `numpy==2.4.6`, `pandas==3.1.1`, `scikit-learn==1.9.1`.
   - **Performance**: Warm latency p50 = 15.10 ms (well within <300ms SLA).

2. **EnsembleRoutineAdapter (`v2.0` - Selectable Routine Baseline)**:
   - Extends the baseline with lifestyle and mobility routine adjustments (time bucket matching, rain adjustments).

3. **StatisticalMarkovAdapter (`v1.0` - Selectable Markov Baseline)**:
   - Computes weighted candidate scores from personal transitions, temporal priors, and proximity decay.

---

## 3. Large Artifact Handling (Git LFS)

Large model binaries (> 50 MB, notably `ml_models/artifacts/v3_ensemble/xgb_model.ubj` at ~72 MB) are tracked using **Git LFS** (`.gitattributes`). After cloning the repository, ensure Git LFS is installed and pull the binary weights:

```bash
git lfs install
git lfs pull
python scripts/verify_package_loads.py
```

If you train a replacement model from scratch or export from Kaggle/Colab, place the updated weights in `ml_models/artifacts/v3_ensemble/` (or a new versioned subfolder) and validate integrity with `scripts/verify_package_loads.py`.

When your trained models are ready from Kaggle, Google Colab, or local training, follow these **3 simple steps**:

### Step 1: Export & Place Model Artifacts
Export your trained weights (recommended format: **ONNX** or Pickle/TorchScript) and place them in a versioned subfolder:
```text
ml_models/
  ├── v3/
  │   ├── xgb_model.onnx       # or xgb_model.pkl
  │   ├── place_index.json     # class index <-> place_id mapping
  │   └── feature_spec.json    # feature ordering specification
  ├── adapter.py
  └── README.md
```

### Step 2: Implement the Adapter Class
In `ml_models/adapter.py` (or in a new file `ml_models/custom_model.py`), implement `BaseLocationPredictor`:

```python
import onnxruntime as ort
import numpy as np
from ml_models.adapter import BaseLocationPredictor

class XGBoostONNXPredictor(BaseLocationPredictor):
    model_name = "XGBoost ONNX Candidate Ranker"
    model_version = "v3.0"

    def __init__(self, model_path: str = "ml_models/v3/xgb_model.onnx"):
        self.session = ort.InferenceSession(model_path)

    def predict(self, context_features, candidate_features, places_map, top_k=5):
        # 1. Assemble feature vectors from context_features + candidate_features
        # 2. Run self.session.run(None, {"features": feature_matrix})
        # 3. Softmax normalize probabilities
        # 4. Return top-K dicts with explanations
        ...
```

### Step 3: Register in ModelRegistry
In `backend/app/services/model_registry.py`, add your adapter:
```python
from ml_models.adapter import XGBoostONNXPredictor

# Inside ModelRegistry.__init__:
self.register(XGBoostONNXPredictor())
```

> [!TIP]
> **Zero Frontend/Backend Refactoring**: Neither FastAPI endpoints (`/predict`) nor the React Leaflet map need any changes. The API contract remains identical!
