# Section 11: System Architecture & Relational Data Model

> **In one sentence:** NextLoc runs as a local two-process web application combining a Vite/React 18 frontend (`127.0.0.1:5173`) and a pre-warmed FastAPI/Uvicorn backend (`127.0.0.1:8000`) backed by SQLite WAL (`data/nextloc.db`) and WebSockets.

## 11.1 Component & Process Topology

All NextLoc product capabilities execute strictly on localhost (`127.0.0.1`) with zero container daemons, external API dependencies, or cloud state. Running `bash start_dev.sh` launches both services and binds deterministic ports:

- **Frontend Presentation Tier (`:5173`):** React 18 SPA bundled via Vite with lazy route chunks, Zustand/Context auth state, MapLibre GL + Deck.gl WebGL spatial layers, Recharts analytics dashboards, Framer Motion transitions (`<AnimatePresence mode="wait">`), and live API wiretap telemetry (`⌘J`).
- **Backend API & ML Runtime (`:8000`):** FastAPI + Uvicorn ASGI worker pre-loading all three `v3_ensemble` models into memory on startup (`417.29 ms` cold load, `~990.3 MB` peak RSS `[measured by us]`), enforcing rate limiting (`slowapi`), structured request timing headers (`X-Request-ID`, `X-Process-Time-Ms`), and a per-user WebSocket broadcast hub (`/ws/location/{user_id}`).
- **Storage Engine (`data/nextloc.db`):** SQLite 3 configured with Write-Ahead Logging (`PRAGMA journal_mode=WAL`, `PRAGMA busy_timeout=30000`, `PRAGMA synchronous=NORMAL`), allowing concurrent HTTP reads alongside single-writer check-in, feedback, and consent mutations without database-lock errors.

![Full NextLoc System Topology & Runtime Data Flow](fig:diag-system-topology)

## 11.2 Relational Database Schema (`data/nextloc.db`)

Ten core tables persist user accounts, venue metadata, trajectory logs, pre-aggregated training features, predictions, user feedback, evaluation metrics, drift baselines, and privacy preferences:

| Table | Primary Key / Indexes | Record Scale | Purpose & Retention Contract |
| :--- | :--- | :--- | :--- |
| `users` | `id` (PK), unique `email`, indexed `external_user_id` (`NYC_10`, `TKY_1`) | **2,687** (`2,682` Foursquare + `5` local demos) `[measured by us]` | Credentials (salted PBKDF2/HMAC), role/A-B cohort (`id < 10`), home anchor |
| `places` | `place_id` (PK, Foursquare hex ID), `city`, `category`, `lat`, `lon` | **640** (`600` covered NYC/TKY + `40` demo) `[measured by us]` | Static POI metadata & city popularity anchors |
| `check_ins` | `id` (PK), `(user_id, timestamp)`, `split` | **233,060** (`231,796` Foursquare + demo rows) `[measured by us]` | Full chronological trajectories with UTC timestamps & `timezone_offset` |
| `sessions` | `id` (PK), `user_id`, `start_time`, `end_time` | **83,427** `[measured by us]` | Temporal trajectory clustering |
| `feature_store` | Composite `(entity_type, entity_id, feature_name)` | **12,665** `[measured by us]` | Train-only (`split='train'`) user/venue stats & transition aggregates |
| `predictions` | `id` (PK), `user_id`, `model_version`, `created_at` | Dynamic runtime log | Persisted request audit trail (`predicted_places`, `latency_ms`, context snapshot) |
| `feedback` | `id` (PK), `prediction_id`, `user_id`, `is_accurate` | Dynamic runtime log | Thumbs up / wrong-destination corrections submitted from `/predict` |
| `model_metrics` | `id` (PK), `model_version`, `metric_name` | Offline + live rows | Stored `Acc@1/5/10` & `MRR` benchmark snapshots served to `/metrics` |
| `drift_baselines` | `id` (PK), `feature_name`, `city` | Train baseline bins | Reference hour, category, and unseen-place distributions for PSI/TVD |
| `user_consents` | `user_id` (FK), `location_tracking`, `background_collection`, `analytics_sharing` | `1` per active user | DPDP Act consent flags & audit timestamps |

![SQLite Entity-Relationship Diagram (10 Core Tables)](fig:diag-er-schema)

## 11.3 End-to-End Inference Sequence (`POST /predict`)

When an authenticated user triggers inference in Prediction Studio, the request traverses six synchronized stages in `< 20 ms` median (without SHAP) `[measured by us]`:

1. **Auth & Guard Middleware:** FastAPI validates the HS256 JWT bearer token, applies rate limits (`600 req/min` global), stamps `X-Request-ID`, and records client start timestamp.
2. **A/B Model Resolution:** `ModelRegistry` checks if the user manually picked a version (`v1.0`, `v2.0`, `v3.0`), otherwise checks whether A/B split testing assigns `user_id < 10` cohorts parity vs `v3_ensemble`.
3. **Train-Safe Feature Construction (`~1.61 ms` p50):** `build_features` reads the user's chronological SQLite history and train-only `feature_store`, shifts coordinates/time if a counterfactual Teleport or What-If simulation timestamp is supplied, checks coverage against `place_to_idx`, and builds the `22`-column vector + `10`-step GRU sequence + `30`-key `context_features`.
4. **Inference or Cold-Start Fallback:** If `user` or `origin` lies outside the 600-venue corpus (e.g., Bengaluru demo accounts), `predict_cold_start` serves calibrated city/global popularity (`is_cold_start = true`). Otherwise `XGBoost`, `LocationGRU`, and `Markov+User` execute jointly (`14.97 ms` p50 combined `[measured by us]`), optionally adding TreeSHAP (`+209.37 ms` p50 `[measured by us]`).
5. **Persistence & WebSocket Emit:** Predictions write asynchronously-safe into `predictions`, `X-Process-Time-Ms` returns in HTTP headers, and connected `/ws/location/{user_id}` listeners update live map markers.

![POST /predict End-to-End Request Sequence Diagram](fig:diag-sequence-predict)

## 11.4 Why SQLite WAL Won Over PostgreSQL for Local Evaluation

Architectural selection across storage engines (`docs/DECISIONS.md` and `backend/app/db/session.py`) weighed full client-server PostgreSQL + PostGIS containers against file-backed SQLite 3 running locally under Write-Ahead Logging (`PRAGMA journal_mode=WAL`). Because NextLoc's primary delivery constraint guarantees zero cloud dependencies, zero Docker daemons, and rapid cold startup across laptops with tight memory and disk budgets (`210–980 MiB` free headroom), provisioning external database daemons creates installation fragility without improving read latency over pre-loaded Python arrays. SQLite WAL enables concurrent FastAPI read queries (`/history`, `/metrics`, `/system/telemetry`) in single-digit milliseconds (`4–12 ms` `[measured by us]`) while handling serialized write bursts cleanly inside its `30,000 ms` busy-timeout window—making single-file database backups (`scripts/db_backup.py`) effortless.

### Key takeaways

- NextLoc keeps all ML runtimes, database files, and web servers inside two lightweight localhost processes with zero cloud dependencies.
- SQLite WAL + `30,000 ms` busy timeout keeps concurrent reads and analytics polling smooth during live check-in and consent mutations `[measured by us]`.
- Clean separation between `users`/`places`/`check_ins` and train-only `feature_store`/`drift_baselines` preserves offline evaluation integrity even while users click live UI controls.

### What could go wrong

- **Unclosed WebGL contexts or duplicate WebSockets across SPA routes:** Mounting multiple `MapLibre` instances or opening redundant `/ws/location` connections exhausts browser GPU contexts (`16`-context limit) or triggers server churn; Section 13 details how `WEBGL_lose_context` and single-socket guards prevent this cleanly.
- **Database busy contention under heavy concurrent writes:** High-concurrency write bursts route through FastAPI's `DB_BUSY` 503 exception handler (`backend/app/main.py`) with retryable error responses rather than hanging connections indefinitely.

### Evidence

- Application entry point & middleware: `backend/app/main.py` and `backend/app/db/session.py`.
- OpenAPI specification & table schemas: `docs/openapi.json` (`81 KB`) and `backend/app/models/*.py`.
- Live health snapshot: `GET /health` → `2,687` users, `640` places, `233,060` check-ins, `83,427` sessions, `12,665` feature_store entries `[measured by us]`.
