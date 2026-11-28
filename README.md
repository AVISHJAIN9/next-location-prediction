# Next Location Prediction Platform (Strictly Localhost Full-Stack)

A production-grade, full-stack human mobility intelligence platform that predicts a user's next visited location (Top-K venue ranking and H3 spatial hexagon classification) using contextual spatio-temporal features, explainable AI attributions, and real-time interactive Leaflet maps.

> [!IMPORTANT]
> **Strict Localhost Architectural Scope:**  
> This platform runs **strictly locally on `localhost`**. It requires **zero external cloud services, zero Docker containers, zero external database daemons (no PostgreSQL/PostGIS server, no Redis server)**. Persistence is handled by SQLite in WAL mode via SQLAlchemy 2.0 and Alembic, with in-process caching, in-memory rate limiting, and in-memory ring-buffer telemetry.

---

## Architecture Overview

```
                      Browser Client (React 18 + Vite)
                           http://localhost:5173
                                     │
           ┌─────────────────────────┼─────────────────────────┐
           │ HTTP (Fetch API)        │                         │ WebSocket (Live Stream)
           ▼                         ▼                         ▼
   FastAPI REST API         Vite Dev Proxy            WebSocket Manager
http://localhost:8000     (auto CORS / routes)    ws://localhost:8000/ws/location/{id}
           │
 ┌─────────┴────────────────────────────────────────────────────────┐
 │ In-Process Backend Services (Python 3.10+)                       │
 │  ├── In-Memory TTL Cache (cachetools, maxsize=1024, TTL=180s)    │
 │  ├── Sliding-Window Rate Limiter (60 req/min per IP/token)       │
 │  ├── Telemetry Store (Ring Buffer, 500 samples, p50/p95/p99)     │
 │  ├── 37-Feature Real-Time Builder (Temporal, Spatial, Mobility) │
 │  ├── Pluggable Model Registry (v1.0 Markov, v2.0 Ensemble)       │
 │  ├── H3 Hexagonal Spatial Engine (Resolution 8 Hexagons)         │
 │  └── Deterministic A/B Routing Controller                        │
 └─────────┬────────────────────────────────────────────────────────┘
           │
           ▼
    SQLite Database (WAL Mode + busy_timeout=5000 + synchronous=NORMAL)
        backend/next_location.db (9 Normalized Tables)
```

---

## Key Features

### 1. Interactive History Map (`/history`)
- **Multi-Layer Leaflet Map**: Switches between OpenStreetMap (Light mode) and CartoDB Dark Matter (Dark mode) automatically.
- **Venue Markers & Polylines**: Distinct category-coded markers with numbered sequence badges and chronological trajectory lines.
- **Interactive Time Slider**: Replay user movements step-by-step or scrub across 12-hour session windows.
- **Category & Date Filters**: Filter check-ins across 10 categories (`Home`, `Office`, `Cafe`, `Gym`, `Metro Station`, `Restaurant`, `Park`, `Shopping Mall`, `University`, `Hospital`).
- **Live Location WebSocket Stream**: Real-time GPS check-in broadcasts rendered dynamically on map.
- **Manual Check-In & DPDP CSV Export**: One-click check-in modal and anonymized CSV download.

### 2. Prediction Studio (`/predict`)
- **Context-Aware Inference**: Generates Top-K next-venue predictions under a strict `< 300ms` SLA budget.
- **H3 Confidence Heatmap**: Renders geographic probability distributions as resolution-8 hexagonal polygons with 1-ring spatial decay.
- **What-If Scenario Simulator**: Override day of week, hour of day, weather conditions, and transport mode to inspect predicted route shifts.
- **XAI Explainability Cards**: Top-4 SHAP-style feature attributions per candidate venue with color-coded directional impacts.
- **Continuous Feedback Loop**: Submit thumbs-up / thumbs-down accuracy ratings directly into SQLite for online evaluation.

### 3. Model Comparison & Telemetry Dashboard (`/dashboard`)
- **Real-Time KPI Strip**: Active model version, p95 prediction latency compliance, cache hit rate, and active WebSockets.
- **Model Offline Benchmark Chart**: Grouped bar visualization comparing Top-1, Top-5, Top-10 Accuracy, and MRR.
- **Live A/B Experimentation Panel**: Toggle traffic splitting (50/50 A/B routing between `v1.0` Markov and `v2.0` Ensemble).
- **Latency Distribution Histogram**: Displays p50, p95, and p99 percentiles against the `< 300ms` reference line.
- **Cache Diagnostics**: Real-time view of TTL cache size, hit/miss counter, and manual cache purge button.
- **Batch Prediction Runner**: Asynchronous background job processor for batch inference over multiple user IDs.

### 4. Privacy & DPDP Act Compliance (`/privacy`)
- **Consent Gate**: Strict consent requirement before location logging or predictive tracking.
- **Right to be Forgotten**: One-click complete account and check-in history purge.
- **Data Anonymization**: CSV export masks PII and rounds coordinates to protect user privacy.

---

## Quickstart (1-Click Local Launch)

### Prerequisites
- **Python 3.10+** (`python3 --version`)
- **Node.js 18+** (`node -v` and `npm -v`)

### macOS / Linux
```bash
./start_dev.sh
```
The script automatically:
1. Validates host environment dependencies (Python 3.10+ and Node.js).
2. Provisions `backend/.venv` and installs Python packages if missing.
3. Installs frontend `node_modules` via `npm` if missing.
4. Checks for SQLite database `backend/next_location.db`; runs Alembic migrations and seeds 40 Bengaluru venues and 5 demo personas if not initialized.
5. Launches FastAPI (`http://localhost:8000`) and Vite (`http://localhost:5173`).
6. Traps `SIGINT`/`SIGTERM` to cleanly terminate all processes upon exit.

### Windows
```cmd
start_dev.bat
```

---

## Platform URLs & Demo Accounts

| Service | Localhost URL |
| :--- | :--- |
| **Frontend Web Application** | [http://localhost:5173](http://localhost:5173) |
| **FastAPI Backend Root** | [http://localhost:8000](http://localhost:8000) |
| **Interactive API Docs (Swagger)** | [http://localhost:8000/docs](http://localhost:8000/docs) |
| **ReDoc Specification** | [http://localhost:8000/redoc](http://localhost:8000/redoc) |
| **Live WebSocket Endpoint** | `ws://localhost:8000/ws/location/{user_id}` |

### Pre-Seeded Bengaluru Demo Personas (Password: `demo123`)

| User ID | Email | Persona / Neighborhood | Primary Trajectory Pattern |
| :---: | :--- | :--- | :--- |
| **1** | `aditi@urbantech.in` | Tech Professional (Indiranagar / MG Road) | Home $\rightarrow$ Third Wave Coffee $\rightarrow$ Tech Park $\rightarrow$ Cult.fit $\rightarrow$ Toit |
| **2** | `rahul@student.in` | University Student (Malleshwaram / IISc) | Hostel $\rightarrow$ IISc Library $\rightarrow$ CTR Dosa $\rightarrow$ Orion Mall $\rightarrow$ Metro |
| **3** | `priya@freelance.in` | Freelance Designer (Koramangala) | Studio $\rightarrow$ DYU Art Cafe $\rightarrow$ Co-working Space $\rightarrow$ Forum South |
| **4** | `vikram@execblr.in` | Corporate Executive (Whitefield / ITPL) | Villa $\rightarrow$ ITPL Boardroom $\rightarrow$ Windmills Craftworks $\rightarrow$ Hotel |
| **5** | `sneha@fitnessblr.in` | Fitness & Health (HSR Layout) | Apartment $\rightarrow$ Cult HSR $\rightarrow$ Organic Cafe $\rightarrow$ Agara Lake Park |

---

## Machine Learning Integration Guide

The system uses a decoupled, pluggable model architecture. ML practitioners can develop models in Kaggle, Colab, or local Jupyter notebooks and plug them in without altering the backend or database.

See [ml_models/README.md](file:///Users/avishjain/Downloads/collegeprojrandwe/ml_models/README.md) for full documentation and code templates.

```python
from ml_models.adapter import BaseLocationPredictor

class CustomTrainedPredictor(BaseLocationPredictor):
    model_name = "LightGBM Spatial Ranker"
    model_version = "v3.0"

    def predict(self, context_features, candidate_features, places_map, top_k=5):
        # 1. Format 37 features
        # 2. Score candidate venues
        # 3. Return calibrated Top-K with SHAP explanations
        return [...]
```

---

## Verification & Testing

### 1. Run Complete Pytest Suite
```bash
backend/.venv/bin/pytest -v
```
Runs all 26 unit and end-to-end integration tests (health, auth, DPDP consent, 37-feature builder, spatial H3, prediction routes, cache invalidation, and complete user journey).

### 2. Frontend Production Build
```bash
cd frontend && npm run build
```
Executes Vite production build verifying zero bundling errors and clean asset generation.

### 3. Concurrent Local Load Test
```bash
backend/.venv/bin/python scripts/load_test.py --base-url http://127.0.0.1:8000 --users 15 --requests 90 --save-report docs/LOAD_TEST_REPORT.md
```
Validates throughput (>150 req/sec) and verifies our `< 300ms` p95 prediction SLA budget under 15 concurrent client workers. Report saved to [docs/LOAD_TEST_REPORT.md](file:///Users/avishjain/Downloads/collegeprojrandwe/docs/LOAD_TEST_REPORT.md).

---

## Repository Structure

```text
├── backend/
│   ├── app/
│   │   ├── api/routes/      # auth, checkins, places, predictions, privacy, ws, health
│   │   ├── core/            # config, spatial (H3), security, cache, rate_limit, telemetry
│   │   ├── db/              # SQLAlchemy session, engine (WAL pragmas), base_class
│   │   ├── models/          # 9 ORM models (User, Place, CheckIn, Session, Split, Feature, ...)
│   │   ├── schemas/         # Strict Pydantic v2 validation schemas
│   │   └── services/        # feature_builder (37 features), model_registry, ab_testing
│   ├── alembic/             # Database migration versions
│   ├── tests/               # 26 comprehensive pytest integration suites
│   ├── requirements.txt     # Python backend dependencies
│   └── next_location.db     # SQLite database file (WAL mode)
├── frontend/
│   ├── src/
│   │   ├── components/      # map/, predict/, dashboard/, history/, common/
│   │   ├── context/         # AuthContext, ThemeContext, ToastContext
│   │   ├── pages/           # LoginPage, RegisterPage, HistoryMapPage, PredictionPage, DashboardPage
│   │   └── services/api.js  # Centralized Axios HTTP and WebSocket client
│   ├── package.json         # React 18, Vite, Tailwind, Leaflet, Recharts
│   └── vite.config.js       # Vite proxy config (/api -> localhost:8000)
├── ml_models/               # BaseLocationPredictor adapter contract & ML guide
├── scripts/
│   ├── seed_db.py           # Seeds 40 Bengaluru venues & 5 demo personas
│   ├── data_pipeline.py     # Sessionizer, temporal split, and feature store compiler
│   └── load_test.py         # Concurrent asyncio load tester with SLA reporter
├── docs/                    # Architecture, API contract, Load test report, Security docs
├── start_dev.sh             # 1-Click launcher for macOS / Linux
├── start_dev.bat            # 1-Click launcher for Windows
└── README.md                # System documentation
```
