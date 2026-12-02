---
id: database-schema
title: Database Schema, Migrations & Seeding
sidebar_position: 6
---

# 06 — Database Schema, Migrations & Seeding

## Entity-Relationship Diagram (9 SQLAlchemy Tables)

```mermaid
erDiagram
    users ||--o{ check_ins : "records"
    users ||--o{ sessions : "has"
    users ||--o{ predictions_log : "receives"
    users ||--o{ feedback : "submits"
    users ||--|| privacy_consents : "governs"
    places ||--o{ check_ins : "located_at"
    sessions ||--o{ check_ins : "groups"
    predictions_log ||--o{ feedback : "rated_by"

    users {
        int id PK
        string name
        string email UK
        string password_hash
        bool is_demo
        datetime created_at
    }
    places {
        string place_id PK
        string name
        string category
        float lat
        float lon
        string h3_cell
        int popularity_count
        int unique_users_count
    }
    check_ins {
        int id PK
        int user_id FK
        string place_id FK
        int session_id FK
        float lat
        float lon
        string h3_cell
        datetime timestamp
        string split_tag
        float temperature
        bool is_raining
    }
    sessions {
        int id PK
        int user_id FK
        datetime start_time
        datetime end_time
        text place_sequence_json
        int checkin_count
        string split_tag
    }
    feature_store {
        int id PK
        string entity_type
        string entity_key
        text payload_json
        datetime updated_at
    }
    predictions_log {
        int id PK
        int user_id FK
        string model_version
        string ab_variant
        string top1_place_id
        float top1_prob
        float latency_ms
        datetime created_at
    }
    feedback {
        int id PK
        int prediction_id FK
        int user_id FK
        bool is_correct
        string actual_place_id
    }
    model_metrics {
        int id PK
        string model_name
        string model_version
        float acc_at_1
        float acc_at_5
        float acc_at_10
        float mrr
        float avg_latency_ms
        string source
        bool is_active
    }
    privacy_consents {
        int id PK
        int user_id FK
        bool location_tracking_allowed
        bool analytics_allowed
        string consent_version
    }
```

## SQLite WAL Configuration

In [backend/app/db/session.py](../../backend/app/db/session.py), SQLAlchemy resolves relative `SQLITE_URL` values under `backend/` and configures every new connection with:
- `PRAGMA foreign_keys=ON;`
- `PRAGMA journal_mode=WAL;`
- `PRAGMA synchronous=NORMAL;`
- `PRAGMA busy_timeout=30000;`
- `PRAGMA cache_size=-64000;`, `PRAGMA temp_store=MEMORY;`, `PRAGMA mmap_size=268435456;`

## Alembic Migrations & Known Schema Drift

Alembic configuration lives in [backend/alembic.ini](../../backend/alembic.ini) and [backend/alembic/env.py](../../backend/alembic/env.py) with initial revision [63cfb1327b14_create_initial_schema.py](../../backend/alembic/versions/63cfb1327b14_create_initial_schema.py).

- **Known Migration Drift:** [metrics.py](../../backend/app/models/metrics.py) defines `ModelMetric.source`, which is queried by `GET /metrics`, yet `63cfb1327b14_create_initial_schema.py` omits `source` from `model_metrics`. Adding the follow-up migration and an autogenerate drift test is tracked in [#17](https://github.com/AVISHJAIN9/next-location-prediction/issues/17).

## Seeding, Ingestion & Feature Store Pipeline

1. **Bengaluru Demo Seed ([scripts/seed_db.py](../../scripts/seed_db.py)):** Populates 40 Bengaluru venues across 10 categories, 5 demo accounts (`is_demo=True`), realistic check-in trajectories, initial `ModelMetric` rows, and sample prediction/feedback records.
2. **Foursquare TSMC2014 Subset Ingestion ([scripts/import_foursquare_subset.py](../../scripts/import_foursquare_subset.py)):** Parses raw NYC/TKY check-in datasets when placed in `data/raw/` (gitignored) into `places`, `users` (`NYC_*`, `TKY_*`), and `check_ins`.
3. **Sessionizer & Feature Compiler ([scripts/data_pipeline.py](../../scripts/data_pipeline.py)):**
   - `rebuild_sessions_and_splits`: Groups consecutive check-ins per user by 24-hour inactivity gaps and assigns chronological 80/10/10 `train` / `val` / `test` `split_tag` values.
   - `rebuild_feature_store`: Computes `user_profile`, `user_transition`, `global_transition`, `place_hour`, `place_dow`, and `place_stats` strictly from `train`-split rows (preventing validation/test leakage).
   - `detect_stay_points` & `export_kaggle_dataset`: Extracts spatial stay clusters and exports cleaned CSV/JSON packages to `exports/kaggle_handoff/`.

Next: [07 — ML Pipeline, Models & Evaluation](07-ml-pipeline-models-and-evaluation.md)
