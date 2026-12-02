# Section 25: Appendices (OpenAPI Contracts, Feature Tables & Reproduction Commands)

> **In one sentence:** This appendix consolidates the complete HTTP/WebSocket route inventory (`docs/openapi.json`), serialized artifact specs, exact reproduction CLI commands, and repository documentation cross-references.

## 25.1 OpenAPI Route & WebSocket Inventory (`backend/app/api/routes/`)

All endpoints run over `http://127.0.0.1:8000` (with WebSocket upgrade on `/ws/location/{user_id}`), exposing structured Swagger schemas inside `docs/openapi.json` (`81 KB`):

| Group | Method & Path | Rate / Auth | Responsibility |
| :--- | :--- | :--- | :--- |
| **Auth** | `POST /auth/register`, `POST /auth/login` | `20/min`, Public | Register account (`>= 6` char password) / issue HS256 JWT bearer (`7d`) |
| **Auth** | `GET /auth/me`, `GET /auth/demo-users`, `POST /auth/demo-switch/{uid}` | JWT / Dev switch | Active user metadata & quick-switcher demo profiles |
| **Check-ins** | `POST /checkin`, `GET /history/{user_id}`, `GET /history/{user_id}/export` | `600/min`, JWT | Insert venue visit, filter history (`category`, `limit`), export CSV (`?anonymize=true`) |
| **Places** | `GET /places/search`, `GET /places/categories`, `GET /places/nearby` | `600/min`, Public/JWT | Foursquare venue text search, 70 categories list, k-ring spatial coordinate scan |
| **Inference** | `POST /predict`, `POST /predict/batch`, `POST /feedback` | `600/min`, JWT | Live `v1.0`/`v2.0`/`v3.0` Top-K prediction (`+include_shap`), batch runner, accuracy feedback |
| **Telemetry** | `GET /metrics`, `GET /metrics/error-analysis`, `GET /system/telemetry`, `GET /system/drift` | Cached (`30–60s`), JWT | Model leaderboard, user error slices, SLA latency series, `PSI`/`TVD` drift |
| **Admin Ops** | `GET /admin/models`, `POST /admin/model-version`, `POST /admin/retrain-trigger`, `GET /system/errors` | JWT | Hot-swap model adapter (`v1.0`/`v2.0`/`v3.0`), rebuild train-only `feature_store`, inspect logs |
| **Privacy** | `GET / PUT /privacy/consent`, `GET /privacy/export`, `DELETE /privacy/my-data` | JWT owner check | DPDP opt-in switches, JSON portability archive, cascade user erasure |
| **Health & WS** | `GET /health`, `WS /ws/location/{user_id}` | Public / User WS | DB row census & uptime; single-socket per-user location broadcast & `ping`/`pong` |

## 25.2 Exact Verification & Reproduction Command Ledger

Every metric stated in Sections `S0`–`S24` can be independently re-executed on localhost from repository root:

```bash
# 1. Start full application (FastAPI :8000 + Vite React :5173)
bash start_dev.sh

# 2. Run Backend & Frontend test suites + Vite production build
backend/.venv/bin/pytest backend/tests -q
cd frontend && npx vitest run && npm run build

# 3. Verify all 7 models end-to-end across all 24,444 chronological test rows (~41 s)
backend/.venv/bin/python scripts/verify_model_accuracy.py

# 4. Recompute A1-A12 empirical datasets, calibration, errors, & timings (~78 s)
backend/.venv/bin/python scripts/build_analysis.py

# 5. Re-capture Playwright annotated desktop & mobile screenshots
backend/.venv/bin/python scripts/capture_screenshots.py

# 6. Run mechanical report & gate checks across app, report, and slides
bash scripts/check_all.sh
```

## 25.3 Hardware, Library & Runtime Stack Manifest

Measured runtime stack versions powering local evaluation (`docs/AI_HANDOFF.md`):

- **Runtime Environment:** Python `3.11` (`backend/.venv`), PyTorch `2.15.0` (CPU inference), XGBoost `3.2.0` (OpenMP `23.1.6`), NumPy `2.4.6`, Pandas `3.1.1`, scikit-learn `1.9.1`, SQLite 3 (WAL mode).
- **Frontend Stack:** React `18`, Vite bundler, Tailwind CSS, MapLibre GL + Deck.gl WebGL, Recharts, Framer Motion, Lucide React icons.
- **Report Documentation Stack:** Vue `3` (`vue-router` hash mode), `marked` Markdown renderer + KaTeX/math typography, inline SVG charts & architecture diagrams, `vite-plugin-singlefile` bundling (`< 10 MB` standalone output).

## 25.4 Documentation Cross-Reference & Figure Index Overview

Beyond runtime source modules, all primary empirical evidence, API schemas, audit matrices, and presentation artifacts reside cleanly inside version-controlled project paths (`docs/` and `report/src/data/`):

- **`docs/CLAIM_LEDGER.md`:** Master numeric provenance ledger tagging every statistic with `[measured by us]` or `[reported by notebook]` alongside its generating command or checksum.
- **`docs/PERFORMANCE_DIAGNOSIS.md`:** Detailed root-cause table covering all 11 diagnosed latency, rate-limit, bundle-size, WebSocket, and GPU cleanup fixes, before/after latency sweeps, and 20-cycle navigation test logs.
- **`docs/AI_HANDOFF.md` & `ml_models/README.md`:** Model adapter contracts (`BaseLocationPredictor`), binary artifact manifests (`v3_ensemble`), ensemble weighting specifications, and exact runtime dependency inventory (`torch 2.15.0`, `xgboost 3.2.0`, `LibOMP 23.1.6`).
- **`docs/EXAMINER_TEST.md`:** Structured 50-question academic adversarial audit + Fresh-Reader usability pass mapping each examiner question directly to exact report sections and verifiable charts.
- **`report/src/data/a01..a12.json` & `summary.json`:** Streamed batch JSON datasets generated by `scripts/build_analysis.py` (`seed=42`, full `24,444` test + `23,004` val splits) powering all interactive tables, step-by-step prediction replays, and vector SVG figures across Sections `S0`–`S25`.

![NextLoc Saved Artifacts & Verification Pipeline Map](fig:diag-artifact-manifest)

## 25.5 Academic Attribution & Demo Checklist Template

To keep local source files clean of personal emails or hardcoded team identities (Truth Rules `T3` & `T4`), attribution slots remain explicitly structured for final course submission customization:

- **Course / Project Track:** `[Fill Course Code & Semester]` — Applied Spatial Machine Learning & Full-Stack Systems
- **Student Contributors:** `[Fill Contributor Names & Roles]` across Data Reconstruction, ML Parity & Explainability, FastAPI/SQLite Hardening, and React/WebGL Engineering
- **Faculty Advisor / Reviewer:** `[Fill Faculty Name & Department]`
- **Pre-Demo Launch Check:** Run `bash scripts/demo_all.sh`, confirm `:8000/health` returns `healthy`, confirm `http://localhost:5173`, `:5180`, and `:5181` tabs open cleanly with `0` console errors, verify Slide 13 Live Demo navigation (`NYC_10` -> `TKY_1`), and run `bash scripts/demo_stop.sh` cleanly after session completion `[measured by us]`.

## 25.6 Step-by-Step Cold Reconstruction Summary (`raw` → `verify` → `demo`)

For independent evaluators reconstructing NextLoc from source archives, four deterministic stages span raw ingestion through live browser verification:

1. **Validate Raw TSV Archives:** Verify single copies of `dataset_TSMC2014_NYC.txt` (`227,428` rows) and `dataset_TSMC2014_TKY.txt` (`573,703` rows) inside `.gitignore`-excluded `data/raw/`.
2. **Import Curated Subset & Rebuild Train Feature Store:** Execute `scripts/import_foursquare_subset.py` followed by train-only `feature_store` construction (`12,665` entries), matching `231,796` check-ins, `2,682` users, `600` places, and `181,666 / 23,004 / 24,444` chronological partitions with zero error.
3. **Verify Test Parity & Compute Analyses:** Run `verify_model_accuracy.py` (`41.0 s`, `PASS` across all 7 models) and `build_analysis.py` (`77.65 s`) to refresh empirical JSON telemetry (`report/src/data/`).
4. **Launch & Gate Integrated Stack:** Run `bash scripts/demo_all.sh` and `bash scripts/check_all.sh` to start ports `:8000`, `:5173`, `:5180`, `:5181`, and `:5190` cleanly and verify automated QA checks across every stack tier. Every appendix table matches current runtime logs so reviewers never encounter stale paths or missing scripts `[measured by us]`.

### Key takeaways

- All API paths, schema structures, and ML artifacts align end-to-end across OpenAPI (`docs/openapi.json`), unit tests (`pytest`/`vitest`), and reproducible CLI scripts.
- Re-running `scripts/check_all.sh` validates application accuracy, single-file report builds, and gate invariants automatically in one pass.

### What could go wrong

- **Running `pytest` or Playwright while omitting virtual environment prefix:** System Python lacks `torch`, `xgboost`, and `playwright`; always invoke `backend/.venv/bin/python` or `backend/.venv/bin/pytest`.

### Evidence

- Full OpenAPI export: `docs/openapi.json` (`81 KB`).
- Evidence snapshots: `docs/evidence/pytest_full.txt`, `docs/evidence/vitest.txt`, `docs/evidence/frontend_build.txt`, `docs/evidence/verify_model_accuracy.txt`, `docs/evidence/build_analysis.txt`.
