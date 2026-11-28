# System Architecture Specification

## 1. System Overview & Monorepo Topology

The Next Location Prediction platform is designed for **strictly local execution** (running on localhost) with a decoupled, high-performance architecture. It serves real-time top-$K$ next-location predictions based on spatio-temporal check-in history, user mobility profiles, and contextual signals.

```mermaid
flowchart TD
    subgraph ClientTier["Client Browser Tier (localhost:5173)"]
        UI["React 18 SPA (Vite + Tailwind CSS)"]
        Map["Leaflet Map Engine (OpenStreetMap/CARTO)"]
        Charts["Recharts Analytics Dashboard"]
        State["Client State & Auth Store"]
    end

    subgraph APITier["FastAPI Application Tier (localhost:8000)"]
        Gateway["FastAPI Gateway (/api/v1 & /)"]
        Security["Security & Rate Limiting (In-Memory Sliding Window)"]
        Cache["In-Memory Cache (TTLCache / cachetools)"]
        Telemetry["Telemetry & Latency Budget Tracker (<300ms)"]
        Health["System & Health Router (/health)"]
    end

    subgraph ServiceTier["Core Engine & Intelligence Tier"]
        FeatureBuilder["37-Feature Engineering Engine\n(Temporal, Spatial, Mobility, Transitions)"]
        ModelService["Pluggable Model Service Interface\n(In-Process Execution)"]
        subgraph Models["Model Adapters"]
            ONNXAdapter["ONNX / ML Adapter (ml_models/)"]
            MarkovAdapter["Markov Transition Matrix Fallback"]
        end
    end

    subgraph DataTier["Data Persistence Tier (Localhost)"]
        SQLiteDB[("SQLite Database (next_location.db)\nSQLAlchemy 2.0 + Alembic")]
        FeatureStore[("Local Feature Store Table\n(Precomputed User Mobility Vectors)")]
    end

    UI -->|"HTTP / REST API"| Gateway
    Map <--> UI
    Charts <--> UI
    Gateway --> Security
    Security --> Cache
    Gateway --> Telemetry
    Gateway --> Health
    Gateway -->|"Prediction Request"| FeatureBuilder
    FeatureBuilder -->|"User History & Context"| SQLiteDB
    FeatureBuilder -->|"Precomputed Aggregates"| FeatureStore
    FeatureBuilder -->|"37-Feature Vector"| ModelService
    ModelService --> ONNXAdapter
    ModelService --> MarkovAdapter
    MarkovAdapter -->|"Transition Counts"| SQLiteDB
    ModelService -->|"Ranked Top-K Candidates"| Gateway
    Gateway -->|"Log Inference & Latency"| SQLiteDB
    Gateway -->|"Structured JSON Response"| UI
```

---

## 2. Entity-Relationship (ER) Data Model

The local SQLite relational model consists of **9 tables** managed via SQLAlchemy 2.0 ORM and Alembic migrations.

```mermaid
erDiagram
    users ||--o{ check_ins : "creates"
    users ||--o{ sessions : "participates_in"
    users ||--o{ predictions_log : "receives"
    users ||--o{ feedback : "submits"
    users ||--o| feature_store : "aggregates"
    users ||--o| privacy_consents : "grants"
    places ||--o{ check_ins : "recorded_at"
    places ||--o{ feedback : "referenced_in"
    predictions_log ||--o{ feedback : "evaluated_by"

    users {
        string id PK "UUID / String primary key"
        string email UK "User email"
        string hashed_password "bcrypt hashed credential"
        string full_name "Display name"
        boolean is_active "Active status"
        boolean is_superuser "Admin privileges"
        float home_lat "Approximate home latitude"
        float home_lon "Approximate home longitude"
        datetime created_at "Registration timestamp"
    }

    places {
        string id PK "Unique Place / Venue ID"
        string name "Place name (e.g. Blue Bottle Coffee)"
        string category "Category (e.g. Cafe, Gym, Train Station)"
        float latitude "WGS84 Latitude"
        float longitude "WGS84 Longitude"
        string h3_res8 "Uber H3 spatial index at Resolution 8"
        string city "City denomination (e.g. Tokyo, NYC)"
        datetime created_at "Place registration timestamp"
    }

    check_ins {
        string id PK "Check-in UUID"
        string user_id FK "Reference to users.id"
        string place_id FK "Reference to places.id"
        datetime timestamp "Check-in timestamp"
        float latitude "Latitude at check-in"
        float longitude "Longitude at check-in"
        string h3_res8 "Spatial index at resolution 8"
        string source "Source label (manual, demo, foursquare)"
        datetime created_at "Record ingestion timestamp"
    }

    sessions {
        string id PK "Session UUID"
        string user_id FK "Reference to users.id"
        datetime start_time "Session window start"
        datetime end_time "Session window end (>24h split)"
        int total_checkins "Check-in count within session"
        float radius_of_gyration "Mobility dispersion metric (km)"
        datetime created_at "Session computation timestamp"
    }

    predictions_log {
        string id PK "Prediction log UUID"
        string user_id FK "Reference to users.id"
        string model_name "Model label (e.g. markov_baseline, xgb_v1)"
        string model_version "Semantic version of model bundle"
        float latency_ms "End-to-end inference latency in ms"
        json top_k_predictions "Serialized array of top-K predicted places"
        string chosen_place_id "Actual place chosen if confirmed"
        datetime created_at "Inference timestamp"
    }

    feedback {
        string id PK "Feedback UUID"
        string prediction_id FK "Reference to predictions_log.id"
        string user_id FK "Reference to users.id"
        boolean is_correct "Whether recommendation matched user intention"
        string actual_place_id FK "Reference to places.id (ground truth)"
        int rank_of_actual "Rank at which actual place was predicted"
        string comments "Qualitative user remarks"
        datetime created_at "Submission timestamp"
    }

    feature_store {
        string id PK "Feature snapshot UUID"
        string user_id FK "Unique user FK (1-to-1)"
        json feature_vector "Latest 37-feature computed dictionary"
        int feature_count "Total feature dimension (37)"
        datetime last_updated "Snapshot refresh timestamp"
    }

    model_metrics {
        string id PK "Metric evaluation UUID"
        string model_name "Target model name"
        string model_version "Evaluated model version"
        float accuracy_at_1 "Acc@1 validation score"
        float accuracy_at_5 "Acc@5 validation score"
        float accuracy_at_10 "Acc@10 validation score"
        float mrr "Mean Reciprocal Rank"
        string evaluation_dataset "Dataset identifier (Foursquare NYC/Tokyo)"
        datetime computed_at "Metric calculation timestamp"
    }

    privacy_consents {
        string id PK "Consent record UUID"
        string user_id FK "Unique user FK (1-to-1)"
        boolean consent_location_tracking "Explicit consent for GPS tracking"
        boolean consent_prediction_personalization "Consent for personalized ML"
        boolean anonymize_history "Flag requesting spatial coordinate jitter"
        datetime consented_at "Initial consent grant timestamp"
        datetime updated_at "Last update timestamp"
    }
```

---

## 3. Architectural Decision Record (ADR): Modular In-Process Model Service

### Context
Next Location Prediction applications require low-latency evaluations to support real-time interactive map queries and "What If" simulation scenarios. Conventional machine learning production designs often adopt an independent inference microservice (e.g., TorchServe, Triton, or dedicated Kubernetes inference pods). However, our system is constrained to strictly localhost execution with zero external daemons.

### Decision
We establish a **modular in-process Python model service boundary**:
1. All models (Markov baselines, ONNX-converted tree models, or PyTorch GRU embeddings) conform to a unified abstract base class: `BaseModelService`.
2. The model service runs **in-process** within the FastAPI application runtime with zero network IPC overhead.
3. The boundary strictly enforces loose coupling: the inference engine accepts a validated, immutable `PredictionContext` object and returns a strongly-typed `TopKPredictionResponse`.

### Rationale
- **Zero Network Latency**: An external microservice incurs HTTP/gRPC serialization, TCP handshake, and socket overhead (20–60 ms on localhost). In-process function invocation completes in `< 1 ms`.
- **Zero Infrastructure Footprint**: No background daemon, Docker container, or socket listener is required. The entire stack spins up with `uvicorn app.main:app`.
- **Pluggable & Extensible**: If production demands horizontal scaling later, the `BaseModelService` implementation can be replaced with an HTTP/gRPC client without modifying FastAPI routing, database logic, or feature extraction.
- **Graceful Fallback**: If an ML model bundle is absent in `ml_models/`, the service seamlessly invokes the SQLite-backed Markov transition matrix adapter.

---

## 4. Latency Budget Specification (< 300 ms Total)

To deliver a fluid user experience on the interactive map, every `/predict` call is subject to a strict **300 ms end-to-end latency budget**. The custom FastAPI middleware monitors every request and emits a structured warning whenever this SLA is breached.

| Stage | Operation Description | Latency Target | Hard Upper Bound |
|---|---|---|---|
| **1. Auth & Validation** | JWT verification, schema validation, rate-limit check | `<= 8 ms` | `<= 15 ms` |
| **2. DB / Feature Store Lookup** | Fetch recent $N$ check-ins & user profile aggregates from SQLite | `<= 35 ms` | `<= 60 ms` |
| **3. 37-Feature Assembly** | Temporal harmonic encoding, H3 cell resolution, transition prob calc | `<= 25 ms` | `<= 45 ms` |
| **4. Model Inference** | In-process execution (ONNX Runtime / Markov baseline) | `<= 40 ms` | `<= 120 ms` |
| **5. Serialization & Logging** | Format top-$K$ candidates, insert predictions_log record, emit response | `<= 20 ms` | `<= 60 ms` |
| **Total End-to-End Budget** | **Client Request to HTTP 200 Delivery** | **`~128 ms`** | **`<= 300 ms`** |

> [!NOTE]
> SQLite query execution uses prepared statements with composite indices on `(user_id, timestamp DESC)` and `h3_res8` to guarantee predictable sub-millisecond retrieval.
