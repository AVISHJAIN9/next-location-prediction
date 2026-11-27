# Architecture Specification

## 1. System Overview & Deployment Topology

```mermaid
flowchart TD
    subgraph Client["Client Browser (React 18 SPA)"]
        UI["UI Pages: Map History / Predict / Dashboard"]
        State["State Management (TanStack Query + Cookie)"]
    end

    subgraph VercelWeb["Vercel Project 1: web (Static + Routing)"]
        StaticAssets["Static HTML/JS/CSS (Vite Build)"]
        RewriteEngine["Vercel Rewrites (/api/* -> api project)"]
    end

    subgraph VercelAPI["Vercel Project 2: api (Python 3.11 Serverless)"]
        FastAPIApp["FastAPI Application"]
        AuthMiddleware["Argon2 + JWT Cookie Middleware"]
        FeatureBuilder["37 Feature Computation Engine"]
        InProcessModel["In-Process Model Runner (ONNX / Fallback Markov)"]
        ModelBundleDir["Model Bundle Files (api/models/<version>/)"]
    end

    subgraph External["External Services"]
        SupabaseDB[("Supabase Postgres (Pooler / NullPool)")]
        OpenMeteo["Open-Meteo Weather API (Free, Lat/Lon)"]
    end

    UI -->|"1. User interacts"| State
    State -->|"2. Requests (same-origin cookies)"| RewriteEngine
    RewriteEngine -->|"3. Transparent proxy"| FastAPIApp
    FastAPIApp -->|"Auth validation"| AuthMiddleware
    FastAPIApp -->|"Fetch user history & stats"| SupabaseDB
    FastAPIApp -->|"Fetch weather context"| OpenMeteo
    FastAPIApp -->|"Extract 37 ML features"| FeatureBuilder
    FeatureBuilder -->|"Feature vector"| InProcessModel
    InProcessModel -.->|"Load manifest & weights"| ModelBundleDir
    FastAPIApp -->|"Log prediction & feedback"| SupabaseDB
    FastAPIApp -->|"Return Top-K JSON response"| RewriteEngine
    RewriteEngine -->|"Deliver payload"| State
```

---

## 2. End-to-End Data Flow of One `/api/predict` Call

```mermaid
sequenceDiagram
    autonumber
    actor User as Client Browser
    participant Web as Vercel Web (/api/* rewrite)
    participant API as FastAPI Function
    participant DB as Supabase Postgres
    participant Weather as Open-Meteo API
    participant Model as In-Process Model Service

    User->>Web: POST /api/predict {user_id, top_k=5, model?} (with JWT Cookie)
    Web->>API: Forward request with headers and cookie
    Note over API: AuthMiddleware validates JWT & throttling
    API->>DB: Query user's recent check-ins (last N visits) & train stats
    DB-->>API: Returns check-in sequence + profile aggregates
    API->>Weather: GET current weather (temp, precip) for user's latest lat/lon
    Weather-->>API: Returns temperature & precipitation status
    Note over API: FeatureBuilder calculates 37 tabular features
    API->>Model: Execute inference (features + sequence)
    alt Model Bundle Available (ONNX / Trained Model)
        Model->>Model: Run ONNX session (XGBoost / GRU / Ensemble)
        Model-->>API: Class probabilities over place vocabulary
    else Bundle Not Present (Fallback Mode)
        Model->>DB: Query Markov transition matrix P(next | current_place)
        DB-->>Model: Transition probabilities
        Model-->>API: Ranked top transitions
    end
    Note over API: Map class indices to place metadata (name, category, lat, lon)
    API->>DB: INSERT into predictions log (prediction_id, user_id, top_k results)
    DB-->>API: Confirmation
    API-->>Web: JSON {prediction_id, model, model_version, cold_start, latency_ms, predictions: [...]}
    Web-->>User: 200 OK with Top-K predictions
```

---

## 3. Decision Log: In-Process Model vs. Microservice

### Decision
Run the ML models **IN-PROCESS** inside the FastAPI Vercel serverless function (using ONNX Runtime / native Python fallback), rather than deploying a standalone model-serving microservice (such as Triton, TorchServe, or a separate FastAPI instance on AWS/GCP/Render).

### Rationale
1. **Audience Scale**: The project has exactly **two users**. A separate microservice introduces unnecessary operational surface, cold starts, and hosting maintenance.
2. **Latency Elimination**: An external microservice adds network round-trips (serialization, TLS handshake, HTTP overhead: 50–150 ms). In-process execution achieves inference within 10–30 ms.
3. **Cost**: Zero additional hosting cost. Both frontend and backend live within Vercel's free tier.
4. **Vercel Footprint**: By converting models to **ONNX** (`.onnx`), runtime size and memory overhead remain compact (typically 10–40 MB for tree models or small GRUs), safely staying below the Vercel 250 MB unzipped bundle limit.
5. **Graceful Fallback**: If no ONNX bundle is installed, an in-process SQL Markov chain provides immediate baseline predictions without any ML dependencies.

---

## 4. Latency Budget per Stage (`/api/predict` Warm Execution)

| Stage | Expected Duration | Notes |
|---|---|---|
| **Vercel Gateway & Rewrite** | 10 – 25 ms | Same-region edge routing |
| **Auth & Cookie Verification** | 1 – 3 ms | Local HMAC-SHA256 JWT decoding |
| **User History & Stats Query** | 20 – 40 ms | Supabase Postgres (indexed on `user_id`, `timestamp DESC`) |
| **Open-Meteo Weather Fetch** | 30 – 60 ms | Fast public API, cached in-memory with 15-min TTL per H3 cell |
| **Feature Extraction (37 features)** | 10 – 20 ms | In-memory vector calculation using precomputed train stats |
| **In-Process Inference (ONNX/Markov)**| 10 – 35 ms | ONNX Runtime CPU execution / Markov matrix lookup |
| **Top-K Ranking & Metadata Join** | 2 – 5 ms | In-memory vocabulary slice |
| **Async Prediction Log Write** | 15 – 30 ms | INSERT into `predictions` table |
| **Total Round-Trip Budget** | **88 – 218 ms** | **Well within the < 300 ms warm target** |

---

## 5. Security & Privacy Plan

### Transport & Origin Security
- **Enforced HTTPS**: Vercel automatically provisions and enforces TLS on all endpoints.
- **Same-Origin Authentication**: The frontend `web/vercel.json` rewrites `/api/*` to the `api` project. The browser communicates exclusively with the frontend origin, allowing cookies to use `SameSite=Lax`, `HttpOnly`, and `Secure` without third-party cookie restrictions.
- **CORS Policy**: Configured to whitelist only the web deployment domain and local development origins (`http://localhost:5173`).

### Secrets Management
- No secrets in source control.
- Application password stored strictly as an **Argon2id** hash in `APP_PASSWORD_HASH`.
- `JWT_SECRET` generated via cryptographically secure random bytes (256-bit).
- Database credentials configured via `DATABASE_URL` (Supabase transaction pooler URL with `NullPool`).

### User Consent & Data Privacy
- **Explicit Consent Gate**: The frontend requires user acknowledgment via `POST /api/consent` before storing personal check-ins.
- **Right to Erasure**: Hard deletion endpoint `DELETE /api/users/{id}/data` purges check-ins, feature history, and prediction logs for that user.
- **Anonymisation Script**: `scripts/anonymize.py` provides utility to strip user identifiers, jitter spatial coordinates, and bucket timestamps before exporting.
- **Database Hardening**: Supabase Postgres Row Level Security (RLS) is enabled with a default `deny all` policy for public anon keys. The FastAPI backend connects with backend database credentials via direct pooler connection.
