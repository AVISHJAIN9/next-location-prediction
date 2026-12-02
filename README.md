# NextLoc — Next Location Prediction Platform

A full-stack human mobility intelligence platform that predicts a user's next visited venue (Top-K venue ranking and H3 spatial hexagon classification) using contextual spatio-temporal features, explainable AI attributions, real-time WebSocket check-in streams, and interactive 2D/3D maps.

> [!IMPORTANT]
> **Strictly Localhost Architectural Scope:**  
> The primary application (`frontend/` + `backend/` + `ml_models/`) runs **strictly locally on `localhost`** with **zero external cloud databases or Docker daemons required**. Persistence uses SQLite in WAL mode via SQLAlchemy 2.0 and Alembic, paired with in-memory TTL caching, sliding-window rate limiting, and ring-buffer telemetry.

---

## Architecture Overview

```text
                      Browser Client (React 18 + Vite)
                           http://localhost:5173
                                     │
           ┌─────────────────────────┼─────────────────────────┐
           │ HTTP (Fetch API)        │                         │ WebSocket (Live Stream)
           ▼                         ▼                         ▼
   FastAPI REST API         Vite Dev Server           WebSocket Manager
http://localhost:8000     (CORS / Dev UI)      ws://localhost:8000/ws/location/{id}
           │
 ┌─────────┴────────────────────────────────────────────────────────┐
 │ In-Process Backend Services (Python 3.10+)                       │
 │  ├── In-Memory TTL Cache (cachetools)                            │
 │  ├── Sliding-Window Rate Limiter (per IP / auth token)           │
 │  ├── Telemetry Store (Ring Buffer, p50/p95/p99 latency)          │
 │  ├── 37-Feature Real-Time Builder (Temporal, Spatial, Mobility)  │
 │  ├── Pluggable Model Registry (v1.0 Markov, v2.0 Routine, v3.0)  │
 │  ├── H3 Hexagonal Spatial Engine (Resolution 8 Hexagons)         │
 │  └── Deterministic A/B Routing & Drift Monitor                   │
 └─────────┬────────────────────────────────────────────────────────┘
           │
           ▼
    SQLite Database (WAL Mode via SQLAlchemy 2.0 + Alembic)
        backend/next_location.db
```

---

## Tech Stack

- **Frontend (`frontend/`)**: React 18, Vite 5, Tailwind CSS, React Router 6, Leaflet (`react-leaflet`), MapLibre GL, Deck.gl 9, Recharts, Framer Motion, Vitest
- **Backend (`backend/`)**: FastAPI, Uvicorn, Pydantic v2 (`pydantic-settings`), SQLAlchemy 2.0, Alembic, `h3`, `python-jose`, `passlib`/`bcrypt`, `cachetools`, `httpx`, Pytest
- **Database**: SQLite (WAL mode) with Alembic migrations (`backend/alembic/`)
- **AI / ML (`ml_models/`)**: XGBoost (`xgb_model.ubj` via Git LFS), PyTorch (`gru_model.pt`), NumPy/SciPy Markov-User transition tables (`markov_user_tables.npz`), scikit-learn, pandas
- **Technical Report & Slides (`report/`, `slides/`)**: Vue 3 + Vite single-file technical report (`report/`) and self-contained HTML/PDF slide deck (`slides/`)

---

## Key Features

1. **Interactive History & 3D Trajectory Map (`/map`)**: Multi-layer Leaflet and MapLibre/Deck.gl maps, chronological trajectory replay, category/date filters, manual check-ins, live WebSocket location stream, and DPDP anonymized CSV export.
2. **Prediction Studio (`/predict`)**: Top-K next-venue inference (`< 300ms` SLA budget), H3 confidence heatmap, What-If scenario simulator (hour, day, weather, transport mode), SHAP-style feature attributions, and user feedback logging.
3. **Model Comparison & Telemetry Dashboard (`/dashboard`)**: KPI strip, model benchmark charts, live A/B routing controls, latency percentiles, cache diagnostics, drift monitoring, and batch inference jobs.
4. **Mobility Insights (`/insights`)**: Circadian activity heatmap, mobility DNA profile, and venue transition flow graph.
5. **Privacy & DPDP Compliance (`/privacy`)**: Explicit consent management and one-click Right to be Forgotten data purge (`DELETE /privacy/my-data`).

---

## Repository Structure

```text
├── backend/                 # Primary FastAPI service, SQLAlchemy models, Alembic, pytest suite
│   ├── alembic/             # Database migration scripts
│   ├── app/
│   │   ├── api/routes/      # auth, checkins, places, predictions, privacy, ws, health
│   │   ├── core/            # config, spatial (H3), security, cache, rate_limit, telemetry
│   │   ├── db/              # SQLAlchemy session (SQLite WAL pragmas) & base models
│   │   ├── models/          # ORM models (User, Place, CheckIn, Session, Feature, Feedback, ...)
│   │   ├── schemas/         # Pydantic v2 request/response schemas
│   │   └── services/        # feature_builder, model_registry, ab_testing, drift_monitor, weather
│   ├── tests/               # Pytest unit & integration tests
│   ├── .env.example         # Backend environment variable template
│   └── requirements.txt     # Backend Python dependencies
├── frontend/                # Primary React 18 + Vite web application
│   ├── src/
│   │   ├── components/      # auth, common, dashboard, insights, layout, map, map3d, predict
│   │   ├── context/         # AuthContext, ThemeContext, ToastContext, WebSocketContext
│   │   ├── pages/           # Login, Register, HistoryMap, Prediction, Dashboard, Insights, Privacy
│   │   ├── services/        # Fetch API client (api.js) & wiretap inspector
│   │   └── utils/           # Geo bounds & mobility analytics helpers
│   ├── .env.example         # Frontend environment variable template
│   └── package.json         # Frontend npm dependencies
├── ml_models/               # Pluggable adapter contract & v3.0 ensemble artifacts
│   ├── artifacts/v3_ensemble/ # gru_model.pt, markov_user_tables.npz, xgb_model.ubj (Git LFS), metadata
│   ├── adapter.py           # BaseLocationPredictor abstract interface
│   ├── ensemble_adapter.py  # v3.0 Ensemble (XGBoost + PyTorch GRU + Markov-User blend)
│   ├── features_v3.py       # Feature extraction helpers
│   └── README.md            # ML integration & Git LFS guide
├── report/                  # Vue 3 technical project report site
├── slides/                  # Offline HTML presentation deck & PDF exports
├── scripts/                 # DB seeding, data pipeline, accuracy verification, load testing, audits
├── docs/                    # Architecture, API contract, claim ledger, load test & security docs
├── api/ & web/              # Earlier lightweight Vercel/PostgreSQL scaffold (reference only)
├── start_dev.sh             # 1-Click dev launcher for macOS / Linux
├── start_dev.bat            # 1-Click dev launcher for Windows
├── .gitattributes           # Git LFS tracking rules (*.ubj)
├── LICENSE                  # MIT License
└── README.md                # Project documentation
```

---

## Prerequisites

- **Python 3.10+** (`python3 --version`)
- **Node.js 18+** and **npm** (`node -v`, `npm -v`)
- **Git LFS** (`git lfs version`) — required to download the 72 MB XGBoost artifact (`ml_models/artifacts/v3_ensemble/xgb_model.ubj`)

After cloning:
```bash
git lfs install
git lfs pull
```

---

## Setup & Run Instructions

### Option A: 1-Click Local Launch

**macOS / Linux:**
```bash
./start_dev.sh
```
This checks Python/Node, provisions `backend/.venv` and `frontend/node_modules` if missing, runs Alembic migrations and seeds demo data when `backend/next_location.db` is absent, and starts FastAPI (`:8000`) + Vite (`:5173`).

**Windows:**
```cmd
start_dev.bat
```

### Option B: Manual Service Setup

#### 1. Backend (`backend/`, port `8000`)
```bash
python3 -m venv backend/.venv
source backend/.venv/bin/activate
pip install -r backend/requirements.txt
cp backend/.env.example backend/.env
```
Start the API from the repository root:
```bash
uvicorn backend.app.main:app --reload --host 127.0.0.1 --port 8000
```

#### 2. Frontend (`frontend/`, port `5173`)
```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```
Open [http://localhost:5173](http://localhost:5173).

#### 3. Technical Report Site (`report/`, port `5180`, optional)
```bash
cd report
npm install
npm run dev
```

---

## Database Setup & Seeding

The backend uses SQLite (`backend/next_location.db`) managed with Alembic (`backend/alembic.ini`).

```bash
cd backend
../backend/.venv/bin/alembic upgrade head
cd ..
backend/.venv/bin/python scripts/seed_db.py
```

`scripts/seed_db.py` seeds 40 Bengaluru venues and 5 demo accounts (password: `password123`):

| User ID | Email | Persona / Neighborhood | Primary Trajectory Pattern |
| :---: | :--- | :--- | :--- |
| **1** | `aarav@demo.local` | Daily Commuter (Indiranagar) | Home → Metro → Office → Cafe → Home |
| **2** | `maya@demo.local` | University Student (Jayanagar) | Home → University → Books → Cafe → Home |
| **3** | `rohan@demo.local` | Remote Developer (Koramangala) | Home → Co-working → Cafe → Gym → Home |
| **4** | `priya@demo.local` | Fitness & Cafe Enthusiast (HSR Layout) | Home → Gym → Cafe → Office → Home |
| **5** | `coldstart@demo.local` | Cold-Start Persona (Zero History) | No seeded check-in history |

> Note: Raw Foursquare NYC/TKY datasets (`data/raw/`) are excluded from git; if present locally, `scripts/import_foursquare_subset.py` and `scripts/data_pipeline.py` can populate extended benchmark splits.

---

## Machine Learning Model (`ml_models/`)

- **Active Default (`v3.0`)**: `EnsembleLocationPredictor` in [ml_models/ensemble_adapter.py](ml_models/ensemble_adapter.py) combines:
  - XGBoost GBDT (`ml_models/artifacts/v3_ensemble/xgb_model.ubj`, ~72 MB, tracked with **Git LFS**)
  - PyTorch GRU (`ml_models/artifacts/v3_ensemble/gru_model.pt`, ~785 KB)
  - Personalized Markov + User tables (`ml_models/artifacts/v3_ensemble/markov_user_tables.npz`, ~1.0 MB)
- **Selectable Baselines**: `v2.0` (`EnsembleRoutineAdapter`) and `v1.0` (`StatisticalMarkovAdapter`) in `ml_models/adapter.py`.
- **Input / Output**: Accepts 30 context/user features + 7 per-candidate features (`37` total) over a 600-venue NYC/Tokyo vocabulary (`place_index.json`), returning Top-K calibrated venue probabilities, H3 cells, distances, and top-4 feature attributions.
- **Verification**:
  ```bash
  backend/.venv/bin/python scripts/verify_package_loads.py
  backend/.venv/bin/python scripts/verify_model_accuracy.py
  ```
See [ml_models/README.md](ml_models/README.md) for the pluggable adapter contract and retraining/export steps.

---

## API Endpoints

Mounted at `/`, `/api`, and `/api/v1` (interactive Swagger docs at [http://localhost:8000/docs](http://localhost:8000/docs)):

| Group | Method & Path | Description |
| :--- | :--- | :--- |
| **Health** | `GET /`, `GET /health` | Service metadata & health check |
| **Auth** | `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `GET /auth/demo-users`, `POST /auth/demo-switch/{user_id}` | Registration, JWT login, demo account switching |
| **Check-ins** | `POST /checkin`, `GET /history/{user_id}`, `GET /history/{user_id}/export` | Log check-ins, query history, anonymized CSV export |
| **Places** | `GET /places/search`, `GET /places/nearby`, `GET /places/categories` | Venue search, spatial proximity, category counts |
| **Predictions & Ops** | `POST /predict`, `POST /predict/batch`, `GET /predict/batch/{job_id}`, `POST /feedback` | Real-time/batch Top-K predictions & feedback |
| **Metrics & Admin** | `GET /metrics`, `GET /metrics/error-analysis`, `GET /admin/models`, `POST /admin/model-version`, `POST /admin/retrain-trigger`, `GET /admin/retrain-status` | Model registry switching, benchmarks & error breakdown |
| **Telemetry & Drift** | `GET /system/telemetry`, `GET /system/drift`, `GET /system/errors` | Latency percentiles, feature drift, recent errors |
| **Privacy** | `GET /privacy/consent`, `PUT /privacy/consent`, `DELETE /privacy/my-data` | DPDP consent & data deletion |
| **WebSocket** | `WS /ws/location/{user_id}` | Live location & check-in broadcast stream |

---

## Verification & Testing

- **Backend pytest suite**: `backend/.venv/bin/pytest -v`
- **Frontend unit tests & production build**: `cd frontend && npx vitest run && npm run build`
- **Load test**: `backend/.venv/bin/python scripts/load_test.py --base-url http://127.0.0.1:8000 --users 15 --requests 90 --save-report docs/LOAD_TEST_REPORT.md` (see [docs/LOAD_TEST_REPORT.md](docs/LOAD_TEST_REPORT.md))

---

## Deployment Notes

- The primary `backend/` + `frontend/` app is designed for local single-node execution using SQLite WAL mode. If deploying behind a reverse proxy or hosting platform:
  - Generate a strong `JWT_SECRET_KEY`, set `APP_ENV=prod` (or `BCRYPT_ROUNDS=12`), and restrict `CORS_ORIGINS` to your deployed frontend origin.
  - Set `VITE_API_BASE_URL` and `VITE_WS_URL` in `frontend/.env` to match the public API origin.
  - Ensure `git lfs pull` runs during build/deploy so `ml_models/artifacts/v3_ensemble/xgb_model.ubj` is materialized rather than an LFS pointer file.
- An earlier serverless reference scaffold (`api/` + `web/`) includes `vercel.json` configs and `.env.example` templates for PostgreSQL/Supabase deployments.

---

## Documentation

The full 12-part engineering and reviewer handbook lives in [docs/handbook/](docs/handbook/README.md):

1. [01 — Overview, Audience & Architectural Scope](docs/handbook/01-overview-and-scope.md)
2. [02 — Repository Layout & Entry Points](docs/handbook/02-repository-layout-and-entry-points.md)
3. [03 — Local Setup, Environment Variables & Runbooks](docs/handbook/03-local-setup-and-runbooks.md)
4. [04 — System Architecture & End-to-End Data Flow](docs/handbook/04-system-architecture-and-data-flow.md)
5. [05 — Backend API, Routers & Core Services](docs/handbook/05-backend-api-and-services.md)
6. [06 — Database Schema, Migrations & Seeding](docs/handbook/06-database-schema-migrations-and-seeding.md)
7. [07 — ML Pipeline, Models & Evaluation](docs/handbook/07-ml-pipeline-models-and-evaluation.md)
8. [08 — Frontend Architecture, Pages & 3D Map Engine](docs/handbook/08-frontend-architecture-and-ui-guide.md)
9. [09 — Security, Privacy & DPDP Compliance](docs/handbook/09-security-privacy-and-compliance.md)
10. [10 — Testing, Verification & Audits](docs/handbook/10-testing-verification-and-audits.md)
11. [11 — Technical Report App, Slides & Operations Scripts](docs/handbook/11-report-slides-and-ops-scripts.md)
12. [12 — Contributing, Known Limitations & Roadmap](docs/handbook/12-contributing-limitations-roadmap.md)

- **Master Engineering Roadmap:** [#71 — `[Tracker] NextLoc Roadmap`](https://github.com/AVISHJAIN9/next-location-prediction/issues/71)

---

## License

Licensed under the [MIT License](LICENSE).
