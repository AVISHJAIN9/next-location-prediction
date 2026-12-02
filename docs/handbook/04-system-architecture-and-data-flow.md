---
id: system-architecture
title: System Architecture & End-to-End Data Flow
sidebar_position: 4
---

# 04 — System Architecture & End-to-End Data Flow

## HTTP Request Lifecycle & Middleware Stack

Every HTTP request entering `backend/app/main.py` passes through:
1. **`CORSMiddleware`** configured from `settings.CORS_ORIGINS`.
2. **`request_telemetry_and_latency_middleware`:**
   - Exempts `/health`, `/api/health`, `/api/v1/health`, `/docs`, `/redoc`, `/openapi.json`, `/static/*`, and `/favicon*` from rate limiting.
   - Enforces `auth_rate_limiter` (20 req/min) on root `/auth/login` and `/auth/register`, and `rate_limiter` (`RATE_LIMIT_PER_MIN`, default 600 req/min) on all other non-exempt paths.
   - Generates or propagates `X-Request-ID`, measures wall-clock duration via `time.perf_counter()`, attaches `X-Process-Time-Ms`, `X-RateLimit-Limit`, and `X-RateLimit-Remaining`, and records latency + 4xx/5xx error events in `TelemetryStore`.
   - Logs structured JSON records (`WARNING` when `latency_ms > LATENCY_BUDGET_MS`).
3. **Router Dispatch** across `/`, `/api`, or `/api/v1`.
4. **Global SQLite Contention Handlers** converting `SQLAlchemyOperationalError` and `sqlite3.OperationalError` into HTTP 503 (`code: "DB_BUSY"`, `Retry-After: 1`).

## Prediction Inference Flow (`POST /predict`)

```mermaid
sequenceDiagram
    participant UI as "React PredictionPage"
    participant API as "FastAPI /predict"
    participant Cache as "PredictionCache (60s)"
    participant FB as "FeatureBuilder (37 feats)"
    participant Reg as "ModelRegistry / v3.0"
    participant DB as "SQLite WAL"

    UI->>API: "POST /predict (user_id, coords, timestamp)"
    API->>Cache: "Lookup SHA/keyed cache entry"
    alt "Cache Hit"
        Cache-->>API: "Cached PredictResponse (cache_hit=true)"
    else "Cache Miss"
        API->>FB: "build_features(db, user_id, coords, time)"
        FB->>DB: "Read check_ins, feature_store, places"
        FB-->>API: "FeatureBuilderResult (37 features + history)"
        alt "Zero history (is_cold_start)"
            API->>Reg: "cold_start_predict(city-aware popularity)"
        else "Has history"
            API->>Reg: "assign_ab_variant -> predict(v3.0/v2.0/v1.0)"
        end
        API->>DB: "INSERT PredictionLog"
        API->>Cache: "Store response_dict"
    end
    API-->>UI: "PredictResponse + H3 heatmap + SHAP"
```

## Check-In & Live WebSocket Flow

```mermaid
sequenceDiagram
    participant Client as "HistoryMapPage / LivePanel"
    participant CheckIn as "POST /checkin"
    participant DB as "SQLite WAL"
    participant Cache as "Caches"
    participant WS as "ConnectionManager (/ws/location/{id})"

    Client->>CheckIn: "POST /checkin (place_id or coords)"
    CheckIn->>DB: "Verify PrivacyConsent.location_tracking_allowed"
    alt "Consent False or Missing"
        CheckIn-->>Client: "HTTP 403 Forbidden"
    else "Consent Allowed"
        CheckIn->>DB: "Assign or split 24h Session, INSERT CheckIn, bump Place popularity"
        CheckIn->>Cache: "Invalidate user prediction cache & observability caches"
        CheckIn->>WS: "broadcast_to_user(checkin_recorded)"
        CheckIn-->>Client: "HTTP 201 CheckInOut"
    end
```

## Startup Model Pre-Warming

At FastAPI boot ([main.py](../../backend/app/main.py)), `startup_model_prewarm` instantiates `ModelRegistry()`, loading `StatisticalMarkovAdapter` (`v1.0`), `EnsembleRoutineAdapter` (`v2.0`), and the singleton `EnsembleLocationPredictor` (`v3.0` XGBoost + PyTorch GRU + Markov-User matrices) into RAM so interactive requests avoid cold disk-load stalls.

Next: [05 — Backend API, Routers & Core Services](05-backend-api-and-services.md)
