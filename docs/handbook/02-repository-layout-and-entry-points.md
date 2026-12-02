---
id: repository-layout
title: Repository Layout & Entry Points
sidebar_position: 2
---

# 02 — Repository Layout & Entry Points

## Root Directory Structure

```text
collegeproject/
├── backend/                 # FastAPI service, SQLAlchemy ORM, Alembic, Pytest suite
│   ├── alembic/             # Schema migration environment & revision scripts
│   ├── app/
│   │   ├── api/routes/      # HTTP & WebSocket routers (7 route modules)
│   │   ├── core/            # Config, security, cache, rate_limit, spatial, telemetry, logging
│   │   ├── db/              # SQLite WAL engine, SessionLocal, declarative Base
│   │   ├── models/          # 9 SQLAlchemy ORM models
│   │   ├── schemas/         # Pydantic v2 request/response contracts
│   │   └── services/        # FeatureBuilder, ModelRegistry, AB testing, drift, weather
│   ├── backups/             # Local SQLite backups & anonymized CSV snapshots (gitignored)
│   ├── tests/               # 10 Pytest modules (46 test functions)
│   ├── alembic.ini          # Alembic CLI configuration
│   ├── conftest.py          # Shared Pytest fixtures
│   └── requirements.txt     # Backend Python dependencies
├── frontend/                # React 18 + Vite 5 + Tailwind + Deck.gl 9 SPA
│   ├── public/              # Static assets (results_plot.png)
│   ├── src/
│   │   ├── components/      # auth, common, dashboard, insights, layout, map, map3d, predict
│   │   ├── context/         # AuthContext, ThemeContext, ToastContext, WebSocketContext
│   │   ├── pages/           # 7 route pages
│   │   ├── services/        # ApiClient (api.js) & HTTP Wiretap bus (wiretap.js)
│   │   └── utils/           # geoBounds.js (+ Vitest suite), mobilityAnalytics.js
│   ├── index.html           # Vite HTML root
│   ├── package.json         # Frontend dependencies & scripts
│   └── vite.config.js       # Chunk splitting & dev server configuration
├── ml_models/               # Pluggable model interface & trained artifacts
│   ├── artifacts/v3_ensemble/ # xgb_model.ubj (Git LFS), gru_model.pt, markov_user_tables.npz, metadata
│   ├── adapter.py           # BaseLocationPredictor, v1.0 Markov, v2.0 Routine adapters
│   ├── ensemble_adapter.py  # v3.0 3-Way Ensemble (XGBoost + LocationGRU + Markov-User)
│   ├── features_v3.py       # 22-feature tabular + 10-step sequence extractor
│   └── README.md            # Adapter contract & Git LFS documentation
├── report/                  # Vue 3 single-file technical report (26 markdown chapters + A1-A12 JSON)
├── slides/                  # Generated 15+6 HTML/PDF slide deck & presenter guide
├── scripts/                 # Seeding, Foursquare ingestion, accuracy, load test & Playwright audits
├── docs/                    # Architecture, API contract, claim ledger, load test & this handbook
├── api/ & web/              # Legacy Vercel starter scaffold (unused by primary app)
├── start_dev.sh             # 1-Click macOS/Linux dev launcher
├── start_dev.bat            # 1-Click Windows dev launcher
└── README.md                # Top-level repository guide
```

## Verified Application Entry Points

| Layer | File | Symbol / Responsibility |
| :--- | :--- | :--- |
| **Backend ASGI** | [backend/app/main.py](../../backend/app/main.py) | `app = FastAPI(...)`, middleware, router mounting (`/`, `/api`, `/api/v1`), startup model prewarm |
| **Database Engine** | [backend/app/db/session.py](../../backend/app/db/session.py) | `engine`, `SessionLocal`, `get_db`, `set_sqlite_pragma` (WAL mode) |
| **ORM Registry** | [backend/app/db/base.py](../../backend/app/db/base.py) | Imports `Base` and all 9 model classes for Alembic discovery |
| **ML Adapter Base** | [ml_models/adapter.py](../../ml_models/adapter.py) | `BaseLocationPredictor`, `StatisticalMarkovAdapter` (`v1.0`), `EnsembleRoutineAdapter` (`v2.0`) |
| **ML Production Ensemble** | [ml_models/ensemble_adapter.py](../../ml_models/ensemble_adapter.py) | `EnsembleLocationPredictor` (`v3.0`), `LocationGRU` |
| **Frontend DOM Root** | [frontend/src/main.jsx](../../frontend/src/main.jsx) | React 18 `createRoot` mounting `<App />` |
| **Frontend Router** | [frontend/src/App.jsx](../../frontend/src/App.jsx) | Providers, `ProtectedRoute` / `PublicRoute`, lazy route splitting |
| **Report App** | [report/src/main.js](../../report/src/main.js) | Vue 3 router & report data viewer ([report/src/App.vue](../../report/src/App.vue)) |
| **1-Click Launcher** | [start_dev.sh](../../start_dev.sh) | Environment check, venv/npm bootstrap, DB migration/seeding, process orchestration |

Next: [03 — Local Setup, Environment Variables & Runbooks](03-local-setup-and-runbooks.md)
