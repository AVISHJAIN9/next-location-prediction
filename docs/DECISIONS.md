# Architectural Decisions Log

This document records key technical decisions, options evaluated, chosen paths, and rationale for the Next Location Prediction project.

---

### DEC-001: Model Serving Strategy — In-Process vs Microservice
- **Context**: The app provides real-time Top-K next-place predictions.
- **Options Considered**:
  1. Standalone model serving container (Triton / TorchServe / Dockerized FastAPI on AWS/Render).
  2. In-process inference directly inside the Vercel Python serverless function.
- **Decision**: In-process execution inside FastAPI serverless using ONNX Runtime with a DB-computed Markov fallback.
- **Rationale**:
  - The application is used by exactly 2 users.
  - Zero additional server costs or maintenance overhead.
  - Reduces cold starts and eliminates network hops, achieving < 200 ms latency.
  - ONNX runtime keeps function bundle under Vercel's 250 MB unzipped limit.

---

### DEC-002: Dual Vercel Projects with Monorepo Architecture
- **Context**: The frontend is a React SPA and the backend is a Python FastAPI app.
- **Options Considered**:
  1. Separate repositories for frontend and backend.
  2. Single Vercel deployment attempting to serve both static files and Python serverless routes.
  3. Single monorepo with two linked Vercel projects (`web` and `api`), with `/api/*` rewritten at the frontend level.
- **Decision**: Monorepo with two Vercel projects (`web/` and `api/`), using `web/vercel.json` rewrites.
- **Rationale**:
  - Keeps code synchronized in a single Git repository.
  - Transparent proxying of `/api/*` from the frontend domain preserves same-origin context for `HttpOnly; Secure; SameSite=Lax` authentication cookies.
  - Allows independent build lifecycles and runtime environments (Node for Vite, Python 3.11 for FastAPI).

---

### DEC-003: Database & Connection Management
- **Context**: Backend runs as serverless functions on Vercel connecting to Supabase Postgres.
- **Options Considered**:
  1. Direct persistent connection pool (`QueuePool`).
  2. Supabase Transaction Pooler (port 6543) with SQLAlchemy `NullPool`.
- **Decision**: Supabase Transaction Pooler with SQLAlchemy 2 `NullPool` and `psycopg3`.
- **Rationale**:
  - Serverless functions can spawn multiple ephemeral instances; persistent connection pools exhaust database connection limits.
  - `NullPool` opens and closes connections per request cleanly while Supavisor manages the physical database connection pool.

---

### DEC-004: ML Feature Leakage Prevention
- **Context**: 37 ML features require historical visit counts, transition probabilities, and user aggregates.
- **Options Considered**:
  1. Compute aggregates over the entire dataset dynamically.
  2. Compute aggregates strictly on the 80% TRAIN split and persist them as static lookup tables in the model bundle / database feature store.
- **Decision**: Precomputed train-only statistics (`train_stats/`) used for all historical feature lookups.
- **Rationale**:
  - Prevents data leakage between validation/test sets and train sets.
  - Guarantees prediction time consistency between Kaggle training pipeline and live serving backend.

---

### DEC-005: Cold-Start Fallback Model
- **Context**: The backend needs to be testable, demoable, and functional before any Kaggle model bundle is trained or uploaded.
- **Options Considered**:
  1. Throw 503 Service Unavailable when model bundle is missing.
  2. Mock random predictions.
  3. Implement a database-computed Markov transition chain / most-frequent place baseline.
- **Decision**: Implement a database-computed 1st-order Markov transition chain with most-frequent place fallback.
- **Rationale**:
  - Ensures full end-to-end functionality from day one.
  - Markov baseline provides realistic, statistically valid predictions directly from user check-in history.
