# NextLoc Claim Ledger (Truth Source)

Every quantitative claim in the NextLoc report, slide deck, presenter guide, and documentation must appear in this ledger with its provenance badge (`measured by us` or `reported by the training notebook`) and the exact command or artifact that verifies it.

---

## 1. Raw & Curated Dataset Counts

| Claim | Value | Badge | Source / Verification Command |
| :--- | :--- | :--- | :--- |
| Raw Foursquare NYC check-ins | 227,428 | measured by us | `wc -l data/raw/dataset_TSMC2014_NYC.txt` |
| Raw Foursquare Tokyo check-ins | 573,703 | measured by us | `wc -l data/raw/dataset_TSMC2014_TKY.txt` |
| Raw Foursquare total check-ins | 801,131 | measured by us | Sum of raw NYC + Tokyo lines |
| Curated venue vocabulary | 600 places (300 NYC, 300 TKY) | measured by us | `ml_models/artifacts/v3_ensemble/place_index.json` & `places_meta.csv` |
| Curated Foursquare user count | 2,682 users | measured by us | `ml_models/artifacts/v3_ensemble/place_index.json` (`user_to_idx`) |
| Curated deduplicated Foursquare check-ins | 231,796 | measured by us | `scripts/import_foursquare_subset.py` |
| Initial context seed check-ins (1 per user) | 2,682 | measured by us | `231,796 - (181,666 + 23,004 + 24,444)` in `scripts/import_foursquare_subset.py` |
| Chronological train split targets | 181,666 | measured by us | `scripts/import_foursquare_subset.py` (`split_tag='train'`) |
| Chronological validation split targets | 23,004 | measured by us | `scripts/import_foursquare_subset.py` (`split_tag='val'`) |
| Chronological test split targets | 24,444 | measured by us | `scripts/import_foursquare_subset.py` & `scripts/verify_model_accuracy.py` |
| Feature store train-only entries | 12,665 | measured by us | `GET /health` (`database_records.feature_store_entries`) |

---

## 2. Offline Accuracy Evaluation (Full 24,444 Test Split)

Evaluated across all **24,444** chronological test instances via `backend/.venv/bin/python scripts/verify_model_accuracy.py` (`docs/evidence/verify_model_accuracy.txt`). Delivered figures come from `ml_models/artifacts/v3_ensemble/results_table.csv` (`reported by the training notebook`).

| Model | Delivered Acc@1 (notebook) | Measured Acc@1 (us) | Delivered Acc@5 (notebook) | Measured Acc@5 (us) | Delivered Acc@10 (notebook) | Measured Acc@10 (us) | Delivered MRR (notebook) | Measured MRR (us) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **MostFrequent** | 32.04% (0.3204) | 32.34% (0.3234) | 65.35% (0.6535) | 65.12% (0.6512) | 75.09% (0.7509) | 74.69% (0.7469) | 0.4675 | 0.4665 |
| **Markov-1** | 26.51% (0.2651) | 26.54% (0.2654) | 51.11% (0.5111) | 51.20% (0.5120) | 61.26% (0.6126) | 61.34% (0.6134) | 0.3816 | 0.3821 |
| **Markov+User** | 33.15% (0.3315) | 33.16% (0.3316) | 68.12% (0.6812) | 68.15% (0.6815) | 77.80% (0.7780) | 77.83% (0.7783) | 0.4868 | 0.4869 |
| **XGBoost** | 35.54% (0.3554) | 35.00% (0.3500) | 64.01% (0.6401) | 63.59% (0.6359) | 72.86% (0.7286) | 72.77% (0.7277) | 0.4861 | 0.4820 |
| **GRU** | 34.38% (0.3438) | 34.36% (0.3436) | 64.26% (0.6426) | 64.28% (0.6428) | 73.49% (0.7349) | 73.46% (0.7346) | 0.4810 | 0.4809 |
| **Ens(XGB+GRU)** | 37.06% (0.3706) | 36.65% (0.3665) | 66.90% (0.6690) | 66.81% (0.6681) | 75.72% (0.7572) | 75.79% (0.7579) | 0.5058 | 0.5032 |
| **Ens(+Markov+User)** | 36.81% (0.3681) | 36.56% (0.3656) | **69.35%** (0.6935) | **69.28%** (0.6928) | **79.05%** (0.7905) | **79.01%** (0.7901) | **0.5135** | **0.5118** |

---

## 3. Model Artifacts & Architecture Parameters

| Claim | Value | Badge | Source |
| :--- | :--- | :--- | :--- |
| Ensemble weights (`XGBoost`, `GRU`, `Markov+User`) | `0.2`, `0.2`, `0.6` | measured by us | `ml_models/artifacts/v3_ensemble/place_index.json` |
| Markov+User personal prior blend weight | `0.4` user prior + `0.6` transition | measured by us | `ml_models/ensemble_adapter.py` & `place_index.json` |
| XGBoost tabular feature count | 22 ordered features | measured by us | `ml_models/features_v3.py` (`FEATURE_NAMES`) |
| GRU sequence length | 10 steps (`seq_len=10`) | measured by us | `ml_models/ensemble_adapter.py` (`LocationGRU`) |
| `xgb_model.ubj` file size | 75,578,199 bytes (72.08 MiB) | measured by us | `docs/evidence/artifacts_info.txt` |
| `gru_model.pt` file size | 803,629 bytes (784.8 KiB) | measured by us | `docs/evidence/artifacts_info.txt` |
| `markov_user_tables.npz` file size | 1,069,122 bytes (1.02 MiB) | measured by us | `docs/evidence/artifacts_info.txt` |

---

## 4. Verification Suites & Runtime Checks (Phase 0 Baseline)

| Claim | Value | Badge | Source |
| :--- | :--- | :--- | :--- |
| Backend test suite | 46 passed, 0 failed | measured by us | `backend/.venv/bin/pytest backend/tests -q` (`docs/evidence/pytest_full.txt`) |
| Frontend Vitest suite | 5 passed, 0 failed | measured by us | `cd frontend && npx vitest run` (`docs/evidence/vitest.txt`) |
| Frontend Vite production build | Initial entry JS `92.68 kB` (gzip `27.47 kB`) | measured by us | `cd frontend && npm run build` (`docs/evidence/frontend_build.txt`) |
| Chrome E2E verification (NYC_10 + TKY_1) | 0 console errors, 0 page errors, city centering & SHAP verified | measured by us | Playwright check (`docs/evidence/phase0_playwright.txt`) |
