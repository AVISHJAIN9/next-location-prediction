# Section 12: Backend Engineering (FastAPI, SQLite WAL, Auth & Streaming)

> **In one sentence:** The FastAPI backend (`backend/app/main.py`) pre-warms `v3_ensemble` at startup, protects SQLite WAL concurrency with `30,000 ms` busy timeouts and `DB_BUSY` HTTP 503 handlers, enforces sliding-window rate limits, and serves single-connection per-user WebSockets.

## 12.1 Request Lifecycle, Rate Limiting & Middleware

Every HTTP call entering Uvicorn on port `8000` traverses stacked FastAPI middleware before routing into modular handlers under `backend/app/api/routes/`:

- **Request Correlation & Timing:** Custom HTTP middleware injects unique UUID `X-Request-ID` headers and high-resolution `X-Process-Time-Ms` telemetry onto every response, surfacing directly in the frontend **API Wiretap (`⌘J`)** drawer.
- **Abuse & Password Protection (`slowapi`):** Global routes enforce `600/minute` thresholds while authentication routes (`/auth/login`, `/auth/register`) clamp bursts at `20/minute`. Passwords hash with PBKDF2/salt plus an in-memory HMAC verification cache, returning standard HS256 JWT bearer tokens (`7-day` expiry).
- **Explicit CORS Origin Allowlist:** Only `http://localhost:5173` and `http://127.0.0.1:5173` (plus configured dev ports when needed) pass browser CORS preflight checks.

## 12.2 SQLite WAL Concurrency & Pre-Warm Architecture

Running real-time inference alongside interactive telemetry polling (`/system/telemetry`, `/system/drift`) and check-in mutations on SQLite requires strict connection hygiene (`backend/app/db/session.py`):

| Setting / Handler | Concrete Configuration | Failure Mode Prevented |
| :--- | :--- | :--- |
| `PRAGMA journal_mode=WAL` | Write-Ahead Logging enabled on `data/nextloc.db` | Readers on `/predict`, `/history`, `/metrics` never block concurrent check-in or feedback writers. |
| `PRAGMA busy_timeout=30000` | `30`-second SQLite lock wait budget | Eliminates spurious `database is locked` exceptions during bursty Playwright or batch scripts. |
| `DB_BUSY` Exception Handler | Returns structured HTTP `503` with `Retry-After` if timeout exhausted | Surfaces clean UI retry prompt instead of unhandled Python 500 tracebacks (`main.py`). |
| Startup Lifespan Pre-Warm | Loads `xgb_model.ubj`, `gru_model.pt`, `markov_user_tables.npz` on boot | Moves `417.29 ms` cold artifact load off the first interactive user `/predict` call `[measured by us]`. |

## 12.3 Core Backend Service Modules

| Service File | Responsibility | Tested Guarantees (`pytest`) |
| :--- | :--- | :--- |
| `services/feature_builder.py` | Constructs strict 30-key `context_features`, 22-column XGB input, `seq_len=10` GRU arrays, counterfactual Teleport/What-If overrides | Preserves exact 30 keys (`test_features.py`); cleanly detects out-of-coverage users |
| `services/model_registry.py` | Hot-swaps `v1.0` (`MostFrequent`), `v2.0` (`Markov`), `v3.0` (`Ensemble`); honors manual `model_version` overrides | Cold load fallback & adapter switch (`46 passed` `[measured by us]`) |
| `services/ab_testing.py` | Deterministic cohort routing (`id < 10` A/B toggle; `id >= 10` Foursquare users pinned to active adapter) | Zero skew across benchmark cohorts (`test_ab_testing.py`) |
| `services/drift_monitor.py` | Computes `PSI` (Population Stability Index) & `TVD` comparing recent check-in distributions against train baselines | Exact baseline parity for NYC/TKY windows (`test_drift_monitor.py`) |
| `api/routes/ws.py` | Single-active-connection per `user_id` `/ws/location/{user_id}` hub with `ping`/`pong` keepalive and live radar events | Evicts stale sockets before opening new ones; ping/pong tested live `[measured by us]` |

![Backend Request, Pre-Warm & SQLite WAL Concurrency Flow](fig:diag-backend-concurrency)

## 12.4 Batch Scoring, Telemetry Endpoints & Health Guarantees

Beyond synchronous single-user inference (`POST /predict`), the backend exposes operational inspection routes consumed by `/dashboard` (`GET /system/telemetry`, `GET /system/drift`, `GET /metrics/error-analysis`, `GET /system/errors`, `GET /admin/models`, and `POST /predict/batch`). When `ModelRegistry` boots or receives a manual hot-swap (`POST /admin/model-version`), the registry validates that required artifact binaries (`xgb_model.ubj`, `gru_model.pt`, `markov_user_tables.npz`) exist cleanly on disk before flipping runtime traffic, eliminating torn or half-initialized state transitions.

For batch predictions (`POST /predict/batch`), requests accept structured arrays of `(user_id, place_id, timestamp)` contexts and deliberately bypass synchronous TreeSHAP computation so multi-row scoring completes at `< 18 ms` per sample rather than incurring `209.37 ms` TreeSHAP tree traversal overhead on every row `[measured by us]`. Every error envelope returns consistent JSON fields (`detail`, `error_code`, `request_id`), while SQLite connection factories verify WAL journal mode (`PRAGMA journal_mode=WAL`) and foreign-key enforcement (`PRAGMA foreign_keys=ON`) on connection pool initialization. Together, these controls ensure FastAPI serves live interactive clicks, background WebSocket pings, and automated verification sweeps concurrently without lock contention or silent schema drift.

![JWT Authentication, Rate Limit & Session Lockout State Diagram](fig:diag-auth-state)

## 12.5 Schema Validation, Observability & Error Envelope Design

Input deserialization inside every FastAPI handler relies on strict Pydantic v2 models enforcing numeric coordinate bounds (`-90 <= lat <= 90`, `-180 <= lon <= 180`), integer range validation (`1 <= top_k <= 20`), and clean optional timestamp parsing before requests reach SQLite or PyTorch tensors. When validation or runtime failures occur, FastAPI emits structured JSON error envelopes pairing HTTP status codes (`400`, `401`, `403`, `422`, `429`, `503`) with `detail` strings and matching `X-Request-ID` headers so client Wiretap inspection (`⌘J`) correlates browser screenshots cleanly against backend Uvicorn terminal traces. Adding route-level middleware timing (`X-Process-Time-Ms`) alongside `GET /system/errors` and `GET /system/telemetry` gives operators full visibility without deploying heavyweight external APM collectors `[measured by us]`.

## 12.6 Rate Limiter Tuning & Non-Blocking Cold-Start Fallback Rules

Early stress benchmarks (`PERFORMANCE_DIAGNOSIS.md`) revealed that an initial `120 req/min` global ceiling inside `slowapi` triggered spurious HTTP `429` rejections whenever React dashboard polling (`5 s` cadence) ran simultaneously alongside rapid WebSocket pings and user clicks. Adjusting global limits cleanly to `600 req/min` while retaining strict `20 req/min` authentication caps on `/auth/login` and `/auth/register` resolved rate lockouts completely across `20`-cycle automated stress tests (`0` errors `[measured by us]`). Inside `FeatureBuilder` and `EnsembleLocationPredictor`, out-of-coverage queries bypass `XGBoost`/`GRU` tensors gracefully via deterministic cold-start branches prioritizing city-matched `places_meta.csv` top venues rather than raising runtime key errors.

### Key takeaways

- Startup model pre-warming isolates `417.29 ms` artifact initialization cleanly, keeping live non-SHAP `/predict` calls around `16.60 ms` median `[measured by us]`.
- SQLite WAL + `30 s` busy timeout + `DB_BUSY` 503 handler prevent concurrency panics under localhost multi-tab polling.
- Strict separation between feature engineering (`ml_models/features_v3.py`), API orchestration (`routes/predictions.py`), and train-only metadata guards guarantees evaluation fidelity.

### What could go wrong

- **Exceeding `/auth/login` `20/min` limit during automated testing:** Automated end-to-end browsers logging sequentially into multiple accounts within `60 s` can receive HTTP `429` if auth rate limits are triggered; UI clients expose clear backoff messaging and test suites reuse session contexts cleanly.
- **Leaking live writes into train statistics:** `POST /checkin` writes rows cleanly into `check_ins` with runtime check tags so aggregate offline metrics (`split='test'`) never silently drift from verified checkpoints.

### Evidence

- Full backend test output (`46 passed, 3 warnings in 28.77s`): `docs/evidence/pytest_full.txt` `[measured by us]`.
- API contract & OpenAPI specification: `docs/openapi.json` (`81 KB`) and `docs/API_CONTRACT.md`.
- Hardware & concurrency hardening audit: `docs/PERFORMANCE_DIAGNOSIS.md`.
