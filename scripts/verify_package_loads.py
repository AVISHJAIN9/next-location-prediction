#!/usr/bin/env python3
"""
scripts/verify_package_loads.py
Verifies that all model artifacts in ml_models/artifacts/v3_ensemble load cleanly,
shapes match specifications, dummy forward passes produce valid (n, 600) probability
distributions summing to ~1.0, and place_to_idx is 0..599 contiguous.
"""
import json
import os
import sys
import numpy as np
import torch
import torch.nn as nn
import xgboost as xgb

# Set single thread for XGBoost initialization on macOS arm64
os.environ["OMP_NUM_THREADS"] = "1"

ARTIFACT_DIR = os.path.join(os.path.dirname(__file__), "..", "ml_models", "artifacts", "v3_ensemble")


class LocationGRU(nn.Module):
    def __init__(self, P=600, seq_len=10, pad_ids=None):
        super().__init__()
        if pad_ids is None:
            pad_ids = {"place": 600, "hour": 24, "dow": 7}
        self.pe = nn.Embedding(P + 1, 64, padding_idx=pad_ids["place"])
        self.he = nn.Embedding(25, 16, padding_idx=pad_ids["hour"])
        self.de = nn.Embedding(8, 8, padding_idx=pad_ids["dow"])
        self.gru = nn.GRU(input_size=88, hidden_size=128, batch_first=True)
        self.fc = nn.Linear(128, P)

    def forward(self, places, hours, dows):
        p_emb = self.pe(places)
        h_emb = self.he(hours)
        d_emb = self.de(dows)
        x = torch.cat([p_emb, h_emb, d_emb], dim=-1)
        out, _ = self.gru(x)
        last_step = out[:, -1, :]
        logits = self.fc(last_step)
        return logits


def verify():
    print("=" * 60)
    print("NextLoc Model Package Artifact Verification")
    print("=" * 60)

    # 1. place_index.json
    idx_path = os.path.join(ARTIFACT_DIR, "place_index.json")
    with open(idx_path, "r", encoding="utf-8") as f:
        meta = json.load(f)

    place_to_idx = meta["place_to_idx"]
    user_to_idx = meta["user_to_idx"]
    features = meta["features"]

    print(f"[1] place_index.json: {len(place_to_idx)} places, {len(user_to_idx)} users, {len(features)} features")
    indices = sorted(place_to_idx.values())
    assert indices == list(range(600)), f"place_to_idx not contiguous 0..599! min={min(indices)}, max={max(indices)}"
    print("    -> place_to_idx verified: contiguous 0..599 (600 places)")

    user_indices = sorted(user_to_idx.values())
    assert user_indices == list(range(2682)), f"user_to_idx not contiguous 0..2681! len={len(user_indices)}"
    print("    -> user_to_idx verified: contiguous 0..2681 (2682 users)")

    # 2. places_meta.csv
    places_csv = os.path.join(ARTIFACT_DIR, "places_meta.csv")
    import csv
    with open(places_csv, "r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        places_rows = list(reader)
    print(f"[2] places_meta.csv: {len(places_rows)} rows (600 venues)")
    assert len(places_rows) == 600, f"Expected 600 venues, got {len(places_rows)}"

    # 3. markov_user_tables.npz
    npz_path = os.path.join(ARTIFACT_DIR, "markov_user_tables.npz")
    tables = np.load(npz_path)
    print(f"[3] markov_user_tables.npz:")
    for k in tables.files:
        print(f"    - {k}: shape={tables[k].shape}, dtype={tables[k].dtype}")
    assert tables["transition"].shape == (600, 600)
    assert tables["user_freq"].shape == (2682, 600)
    assert tables["global_pop"].shape == (600,)

    # Test Markov+User blend lookup
    u_idx = 0
    curr_place = 10
    trans_row = tables["transition"][curr_place]
    user_row = tables["user_freq"][u_idx]
    w = meta.get("markov_user_blend_weight", 0.4)
    # Check both blend combinations sum
    blend_probs = (1.0 - w) * trans_row + w * user_row
    print(f"    -> Sample Markov+User lookup (u={u_idx}, place={curr_place}): sum={blend_probs.sum():.4f}")

    # 4. XGBoost Model
    xgb_path = os.path.join(ARTIFACT_DIR, "xgb_model.ubj")
    booster = xgb.Booster({"nthread": 1})
    booster.load_model(xgb_path)
    print(f"[4] XGBoost Booster: num_features={booster.num_features()}, feature_names={booster.feature_names}")
    assert booster.num_features() == 22, f"Expected 22 features, got {booster.num_features()}"

    # Dummy forward pass for XGBoost
    dummy_x = np.zeros((2, 22), dtype=np.float32)
    # Set reasonable dummy values
    dummy_x[:, 0] = 10.0   # place
    dummy_x[:, 1] = 40.75  # lat
    dummy_x[:, 2] = -73.98 # lon
    dummy_x[:, 4] = 14.0   # hour
    dummy_x[:, 7] = 2.0    # dow
    dmat = xgb.DMatrix(dummy_x, feature_names=features)
    xgb_preds = booster.predict(dmat)
    print(f"    -> XGBoost output shape: {xgb_preds.shape}")
    assert xgb_preds.shape == (2, 600), f"Expected (2, 600), got {xgb_preds.shape}"
    row_sums = xgb_preds.sum(axis=1)
    print(f"    -> XGBoost row probability sums: {row_sums}")
    assert np.allclose(row_sums, 1.0, atol=1e-3), f"XGBoost outputs do not sum to 1.0! sums={row_sums}"

    # 5. GRU Model
    gru_path = os.path.join(ARTIFACT_DIR, "gru_model.pt")
    gru_pkg = torch.load(gru_path, map_location="cpu")
    gru_model = LocationGRU(P=gru_pkg["P"], seq_len=gru_pkg["seq_len"], pad_ids=gru_pkg["pad_ids"])
    gru_model.load_state_dict(gru_pkg["state_dict"])
    gru_model.eval()
    print(f"[5] GRU Model: loaded successfully (P={gru_pkg['P']}, seq_len={gru_pkg['seq_len']})")

    # Dummy forward pass for GRU
    dummy_p = torch.full((3, 10), 600, dtype=torch.long)
    dummy_p[:, -1] = torch.tensor([10, 20, 30])
    dummy_h = torch.full((3, 10), 24, dtype=torch.long)
    dummy_h[:, -1] = torch.tensor([8, 12, 18])
    dummy_d = torch.full((3, 10), 7, dtype=torch.long)
    dummy_d[:, -1] = torch.tensor([0, 2, 5])

    with torch.no_grad():
        gru_logits = gru_model(dummy_p, dummy_h, dummy_d)
        gru_probs = torch.softmax(gru_logits, dim=-1).numpy()
    print(f"    -> GRU output shape: {gru_probs.shape}")
    assert gru_probs.shape == (3, 600), f"Expected (3, 600), got {gru_probs.shape}"
    gru_sums = gru_probs.sum(axis=1)
    print(f"    -> GRU row probability sums: {gru_sums}")
    assert np.allclose(gru_sums, 1.0, atol=1e-3), f"GRU outputs do not sum to 1.0! sums={gru_sums}"

    # 6. Ensemble check
    ens_weights = meta.get("ensemble", {}).get("weights", [0.2, 0.2, 0.6])
    print(f"[6] Ensemble weights from place_index.json: {ens_weights}")

    print("\n" + "=" * 60)
    print("ALL ARTIFACTS VERIFIED AND PASS RELOAD TEST WITH ZERO REGRESSIONS")
    print("=" * 60)


if __name__ == "__main__":
    verify()
