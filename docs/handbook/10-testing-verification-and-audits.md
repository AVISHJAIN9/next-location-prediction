---
id: testing-audits
title: Testing, Verification & Audits
sidebar_position: 10
---

# 10 — Testing, Verification & Audits

## Automated Test Suites

### 1. Backend Pytest Suite (`46` test functions across `10` modules)
Run from the repository root:
```bash
backend/.venv/bin/pytest -v
```

| Test Module | Count | Scope |
| :--- | :---: | :--- |
| [test_health.py](../../backend/tests/test_health.py) | 4 | `/health`, `/api/v1/health`, OpenAPI schema, `/` |
| [test_step3_routes.py](../../backend/tests/test_step3_routes.py) | 5 | Auth lifecycle, consent gate & check-in, history/CSV export, place search/nearby, demo switch |
| [test_step4_features_and_models.py](../../backend/tests/test_step4_features_and_models.py) | 6 | 37-feature builder, cold-start detection, `v1.0`/`v2.0` adapters, registry hot-swap, latency |
| [test_step5_predictions_and_system.py](../../backend/tests/test_step5_predictions_and_system.py) | 10 | `/predict` cache hits & invalidation, feedback, batch jobs, admin switch, retrain, telemetry, 429 rate limit, WebSocket |
| [test_step11_gap_closer.py](../../backend/tests/test_step11_gap_closer.py) | 5 | Offline weather fallback, `/system/drift`, `/metrics/error-analysis`, `/system/errors`, stay-point detection |
| [test_step12_real_world.py](../../backend/tests/test_step12_real_world.py) | 5 | HMAC verify cache, weather metadata, strict auth rate limit, cache invalidation, SQLite busy 503 handler |
| [test_step13_v3_ensemble.py](../../backend/tests/test_step13_v3_ensemble.py) | 4 | `v3.0` singleton, in-vocab prediction, cold-start fallback, registry hot-swap |
| [test_feature_store_and_drift.py](../../backend/tests/test_feature_store_and_drift.py) | 5 | Train-only feature store (no leakage), drift baseline parity, NYC/TKY cold start & drift, `test_set_final` metrics |
| [test_model_accuracy.py](../../backend/tests/test_model_accuracy.py) | 1 | 2,000-sample `v3.0` accuracy verification |
| [test_e2e_journey.py](../../backend/tests/test_e2e_journey.py) | 1 | Full register -> consent -> check-in -> predict -> feedback -> delete lifecycle |

### 2. Frontend Vitest Suite (`5` test cases)
Run from `frontend/`:
```bash
npx vitest run
```
- [geoBounds.test.js](../../frontend/src/utils/__tests__/geoBounds.test.js) covers `computeCenterAndZoom` bounds and city resolution across empty, NYC, Tokyo, and Bengaluru inputs.

## Verification & Benchmarking Scripts (`scripts/`)

- **Browser & UI Audits (Playwright):** [browser_audit.py](../../scripts/browser_audit.py), [verify_real_world_cases.py](../../scripts/verify_real_world_cases.py), [test_20x_navigation.py](../../scripts/test_20x_navigation.py), [test_user_journey.py](../../scripts/test_user_journey.py).
- **Load & Performance:** [load_test.py](../../scripts/load_test.py) (asyncio concurrent workers; report at [LOAD_TEST_REPORT.md](../../docs/LOAD_TEST_REPORT.md)), [measure_baseline.py](../../scripts/measure_baseline.py), [profile_v3_performance.py](../../scripts/profile_v3_performance.py).
- **Model Accuracy & Package Integrity:** [verify_package_loads.py](../../scripts/verify_package_loads.py), [verify_model_accuracy.py](../../scripts/verify_model_accuracy.py), [verify_stage1c_http_predictions.py](../../scripts/verify_stage1c_http_predictions.py).
- **Stored Evidence Logs:** Prior execution outputs reside in `docs/evidence/` and `docs/audit/` (treat as historical snapshots; re-run suites after code edits).

## Current Testing Gaps

- No GitHub Actions CI workflow runs tests automatically yet ([#53](https://github.com/AVISHJAIN9/next-location-prediction/issues/53), [#58](https://github.com/AVISHJAIN9/next-location-prediction/issues/58), [#59](https://github.com/AVISHJAIN9/next-location-prediction/issues/59)).
- No automated route-by-route auth matrix test exists ([#11](https://github.com/AVISHJAIN9/next-location-prediction/issues/11)).
- Frontend React components, `mobilityAnalytics.js`, and `api.js` currently lack unit/integration tests ([#57](https://github.com/AVISHJAIN9/next-location-prediction/issues/57)).

Next: [11 — Technical Report App, Slides & Operations Scripts](11-report-slides-and-ops-scripts.md)
