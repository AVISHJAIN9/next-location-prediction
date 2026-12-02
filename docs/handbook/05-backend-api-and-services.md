---
id: backend-api
title: Backend API, Routers & Core Services
sidebar_position: 5
---

# 05 — Backend API, Routers & Core Services

## Router Architecture & Prefix Mounting

In [backend/app/main.py](../../backend/app/main.py), `api_router` aggregates 6 HTTP route modules and mounts them simultaneously under `/api/v1`, `settings.API_V1_STR` (`/api`), and root `/`. The WebSocket router (`ws_router`) is likewise mounted at `/`, `/api`, and `/api/v1`. Interactive specs live at `/docs`, `/redoc`, and `/openapi.json` (exported to [docs/openapi.json](../../docs/openapi.json)).

## Endpoint Inventory (30 Active Routes)

| Module | Method & Path | Handler | Auth Dependency |
| :--- | :--- | :--- | :--- |
| `main.py` | `GET /` | `root` | None |
| [health.py](../../backend/app/api/routes/health.py) | `GET /health` | `health_check` | None |
| [auth.py](../../backend/app/api/routes/auth.py) | `POST /auth/register` | `register` | None |
| `auth.py` | `POST /auth/login` | `login` | None |
| `auth.py` | `GET /auth/me` | `get_current_user_profile` | `get_current_user` |
| `auth.py` | `GET /auth/demo-users` | `list_demo_users` | None |
| `auth.py` | `POST /auth/demo-switch/{user_id}` | `switch_demo_persona` | None |
| [checkins.py](../../backend/app/api/routes/checkins.py) | `POST /checkin` | `record_checkin` | `get_optional_current_user` |
| `checkins.py` | `GET /history/{user_id}` | `get_user_history` | None |
| `checkins.py` | `GET /history/{user_id}/export` | `export_user_history_csv` | None |
| [places.py](../../backend/app/api/routes/places.py) | `GET /places/search` | `search_places` | None |
| `places.py` | `GET /places/nearby` | `get_nearby_places` | None |
| `places.py` | `GET /places/categories` | `get_place_categories` | None |
| [predictions.py](../../backend/app/api/routes/predictions.py) | `POST /predict` | `predict_next_location` | None |
| `predictions.py` | `POST /predict/batch` | `launch_batch_prediction_job` | None |
| `predictions.py` | `GET /predict/batch/{job_id}` | `get_batch_job_status` | None |
| `predictions.py` | `POST /feedback` | `submit_prediction_feedback` | None |
| `predictions.py` | `GET /metrics` | `get_metrics_dashboard` | None |
| `predictions.py` | `GET /metrics/error-analysis` | `get_error_analysis` | None |
| `predictions.py` | `GET /admin/models` | `list_admin_models` | None |
| `predictions.py` | `POST /admin/model-version` | `set_admin_model_version` | None |
| `predictions.py` | `POST /admin/retrain-trigger` | `trigger_local_retrain_refresh` | None |
| `predictions.py` | `GET /admin/retrain-status` | `get_retrain_status` | None |
| `predictions.py` | `GET /system/telemetry` | `get_system_telemetry` | None |
| `predictions.py` | `GET /system/drift` | `get_system_drift_report` | None |
| `predictions.py` | `GET /system/errors` | `get_system_errors` | None |
| [privacy.py](../../backend/app/api/routes/privacy.py) | `GET /privacy/consent` | `get_privacy_consent` | `get_current_user` |
| `privacy.py` | `PUT /privacy/consent` | `update_privacy_consent` | `get_current_user` |
| `privacy.py` | `DELETE /privacy/my-data` | `right_to_be_forgotten` | `get_current_user` |
| [ws.py](../../backend/app/api/routes/ws.py) | `WS /ws/location/{user_id}` | `websocket_location_stream` | None |

> **Audit Note:** Hardening authentication and admin authorization across prediction, history, WebSocket, and admin/system routes is tracked in Milestone M1 ([#1](https://github.com/AVISHJAIN9/next-location-prediction/issues/1)–[#4](https://github.com/AVISHJAIN9/next-location-prediction/issues/4)).

## Core Infrastructure & Service Modules

- **Spatial Utilities ([spatial.py](../../backend/app/core/spatial.py)):** LRU-cached H3 resolution-8 quantization (`latlng_to_h3`), k-ring neighbors (`h3_neighbors`), polygon boundary lookup (`h3_to_boundary_coords`), and Haversine distance (`haversine_km`).
- **Prediction & Observability Caches ([cache.py](../../backend/app/core/cache.py), `predictions.py`):** Thread-safe `PredictionCache` (`TTLCache`, maxsize=1024, TTL=`CACHE_TTL_SECONDS`) plus 60s `_drift_cache` and 30s `_error_analysis_cache`. Check-ins, feedback, model switches, and pipeline refreshes invalidate affected entries.
- **Rate Limiter ([rate_limit.py](../../backend/app/core/rate_limit.py)):** Sliding-window `deque` per client identifier (`ip:<host>` or `auth:<hash>`). Note: `main.py` checks `path in ("/auth/login", "/auth/register")` literally, which misses `/api/` and `/api/v1/` prefixes (tracked in [#6](https://github.com/AVISHJAIN9/next-location-prediction/issues/6)).
- **Non-Blocking Weather ([weather.py](../../backend/app/services/weather.py)):** Checks a 30-minute `TTLCache` keyed on ~1.1 km rounded `(lat, lon)` cells; on miss, returns immediate fallback (`26.0°C`, `offline_default`) and warms via a 2-worker `ThreadPoolExecutor` calling Open-Meteo (`PYTEST_CURRENT_TEST` bypasses external HTTP).
- **A/B Routing ([ab_testing.py](../../backend/app/services/ab_testing.py)):** Deterministic split for demo user IDs `< 10` when enabled (`even -> active model`, `odd -> challenger`); currently resets on restart (tracked in [#29](https://github.com/AVISHJAIN9/next-location-prediction/issues/29)).
- **Structured Logging & Telemetry ([logging_config.py](../../backend/app/core/logging_config.py), [telemetry.py](../../backend/app/core/telemetry.py)):** JSON formatter and 500-sample ring buffer computing p50/p95/p99 and SLA compliance.

Next: [06 — Database Schema, Migrations & Seeding](06-database-schema-migrations-and-seeding.md)
