# Next Location Prediction App

A full-stack web application predicting a user's next visited location (Top-K classification over places/H3 cells) from check-in histories, with explainability, interactive map visualization, and model comparison.

## Architecture & Technology Stack
- **Frontend**: React 18, Vite, TypeScript, Tailwind CSS, React Router, TanStack Query, Leaflet, h3-js, Recharts.
- **Backend**: FastAPI (Python 3.11), SQLAlchemy 2 (`NullPool`), psycopg3, Alembic, Pydantic Settings.
- **Database**: Supabase Postgres (or local PostGIS Docker).
- **ML Serving**: In-process ONNX Runtime (XGBoost / LightGBM, GRU) with built-in Markov baseline fallback.
- **Deployment**: Monorepo deployed to two Vercel projects (`web` and `api`) with same-origin cookie rewrites.

---

## Directory Layout
```text
├── api/                  # FastAPI backend
│   ├── alembic/          # Database migrations
│   ├── app/              # Application package (auth, models, routes, services)
│   ├── models/v1/        # ML model bundle (manifest, ONNX weights, stats)
│   ├── scripts/          # Database seed & utility scripts
│   ├── index.py          # Vercel serverless entry point
│   ├── requirements.txt  # Python dependencies
│   └── vercel.json       # Vercel function configuration
├── web/                  # Vite React TypeScript frontend
│   ├── src/              # Components, pages, hooks, api client
│   ├── package.json      # Frontend dependencies
│   ├── tailwind.config.js# Styling configuration
│   ├── vite.config.ts    # Build config & local /api proxy
│   └── vercel.json       # Production rewrites (/api/* -> API domain)
├── docs/                 # Documentation (Brief, Architecture, Decisions, Progress)
├── scripts/              # Repository-level automation scripts
├── docker-compose.yml    # Local PostGIS container
├── .env.example          # Environment variable reference
└── README.md
```

---

## Quickstart (Local Development)

### 1. Database Setup
Start the local PostGIS container:
```bash
docker-compose up -d
```

### 2. Backend Setup
```bash
cd api
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp ../.env.example .env

# Run FastAPI with live reload:
uvicorn app.main:app --reload --port 8000
```
Verify backend health: `http://localhost:8000/api/health`

### 3. Frontend Setup
```bash
cd web
npm install
npm run dev
```
Open `http://localhost:5173` in your browser.
Vite proxies `/api/*` requests to `http://localhost:8000`.

---

## Documentation
- [Project Brief](file:///docs/PROJECT_BRIEF.md): Core requirements, ML contract, and endpoints.
- [Architecture](file:///docs/ARCHITECTURE.md): System diagrams, data flow, latency budget, and security plan.
- [Decisions Log](file:///docs/DECISIONS.md): Architectural decision records (ADRs).
- [Progress Tracker](file:///docs/PROGRESS.md): Step-by-step progress checklist.
- [Future Work](file:///docs/FUTURE_WORK.md): Deliberately descoped items and next iterations.
