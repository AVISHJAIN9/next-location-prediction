---
id: local-setup
title: Local Setup, Environment Variables & Runbooks
sidebar_position: 3
---

# 03 — Local Setup, Environment Variables & Runbooks

## Prerequisites

- **Python 3.10+** (`python3 --version`)
- **Node.js 18+ and npm** (`node -v`, `npm -v`)
- **Git LFS** (`git lfs version`) — required to materialize `ml_models/artifacts/v3_ensemble/xgb_model.ubj` (~72 MB) after cloning:

```bash
git lfs install
git lfs pull
```

## Option A: One-Click Local Launch

**macOS / Linux:**
```bash
./start_dev.sh
```

**Windows:**
```cmd
start_dev.bat
```

`start_dev.sh` performs five automated steps:
1. Verifies Python 3.10+ and Node.js.
2. Provisions `backend/.venv` and installs `backend/requirements.txt` if missing.
3. Installs `frontend/node_modules` if missing.
4. If `backend/next_location.db` is absent, runs `alembic upgrade head`, `scripts/seed_db.py`, and `scripts/data_pipeline.py`.
5. Starts Uvicorn on `127.0.0.1:8000`, polls `/health`, then launches Vite on `localhost:5173`.

## Option B: Manual Service Setup

### 1. Backend API (`http://localhost:8000`)
```bash
python3 -m venv backend/.venv
source backend/.venv/bin/activate
pip install -r backend/requirements.txt
cp backend/.env.example backend/.env
cd backend && ../backend/.venv/bin/alembic upgrade head && cd ..
backend/.venv/bin/python scripts/seed_db.py
backend/.venv/bin/python scripts/data_pipeline.py
backend/.venv/bin/uvicorn backend.app.main:app --reload --host 127.0.0.1 --port 8000
```

### 2. Frontend SPA (`http://localhost:5173`)
```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

### 3. Technical Report Viewer (`http://localhost:5180`, optional)
```bash
cd report
npm install
npm run dev
```

## Environment Variable Reference

### Backend (`backend/.env` from [backend/.env.example](../../backend/.env.example))

| Variable | Code Reader | Default / Local Example | Purpose |
| :--- | :--- | :--- | :--- |
| `PROJECT_NAME` | `config.py` | `"Next Location Prediction API"` | OpenAPI title |
| `VERSION` | `config.py` | `"1.0.0"` | API semantic version |
| `API_V1_STR` | `config.py` | `"/api"` | Secondary router prefix |
| `SQLITE_URL` | `config.py` | `sqlite:///./next_location.db` | Relative/absolute SQLite path |
| `JWT_SECRET_KEY` | `config.py` | Placeholder in `.env.example` | HS256 signing key (must override in production) |
| `JWT_ALGORITHM` | `config.py` | `HS256` | JWT signing algorithm |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `config.py` | `10080` | Session lifetime in minutes |
| `APP_ENV` | `security.py` | `dev` | Switches default bcrypt work factor (`4` in dev, `12` otherwise) |
| `BCRYPT_ROUNDS` | `security.py` | `4` (dev) / `12` | Explicit bcrypt cost override |
| `CORS_ORIGINS` | `config.py` | `["http://localhost:5173","http://127.0.0.1:5173"]` | Allowed browser origins |
| `RATE_LIMIT_PER_MIN` | `config.py` | `600` | Sliding-window cap per client identifier |
| `CACHE_TTL_SECONDS` | `config.py` | `60` | Prediction response cache TTL |
| `LATENCY_BUDGET_MS` | `config.py` | `300` | SLA warning threshold in middleware |
| `LOG_LEVEL` | `config.py` | `INFO` | Python root logging level |
| `ENABLE_LIVE_WEATHER` | `config.py` | `true` | Enables background Open-Meteo fetching |

### Frontend (`frontend/.env` from [frontend/.env.example](../../frontend/.env.example))

| Variable | Code Reader | Local Example | Purpose |
| :--- | :--- | :--- | :--- |
| `VITE_API_BASE_URL` | [api.js](../../frontend/src/services/api.js) | `http://localhost:8000` | FastAPI HTTP base URL |
| `VITE_WS_URL` | [WebSocketContext.jsx](../../frontend/src/context/WebSocketContext.jsx) | `ws://localhost:8000` | WebSocket base URL |
| `VITE_WS_BASE_URL` | `frontend/.env.example` | `ws://localhost:8000` | Legacy alias documented in example |

## Pre-Seeded Demo Personas

`scripts/seed_db.py` creates 40 Bengaluru venues and 5 demo accounts (`is_demo=True`, initialized for quick local evaluation):
1. `aarav@demo.local` — Daily Commuter (Indiranagar)
2. `maya@demo.local` — University Student (Jayanagar)
3. `rohan@demo.local` — Remote Developer (Koramangala)
4. `priya@demo.local` — Fitness & Cafe Enthusiast (HSR Layout)
5. `coldstart@demo.local` — Cold-Start Persona (0 seeded check-ins)

Next: [04 — System Architecture & End-to-End Data Flow](04-system-architecture-and-data-flow.md)
