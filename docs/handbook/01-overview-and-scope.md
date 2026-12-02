---
id: overview-and-scope
title: Overview, Audience & Architectural Scope
sidebar_position: 1
---

# 01 — Overview, Audience & Architectural Scope

## What NextLoc Does

**NextLoc** is a full-stack human mobility intelligence platform that records user venue check-ins, computes 37 spatio-temporal and behavioral mobility features, and ranks Top-K next destination candidates alongside hexagonal spatial confidence heatmaps and feature attributions.

Core user capabilities implemented in the codebase include:
- **Interactive 3D History & Trajectory Replay (`/map`):** Visualize check-ins over MapLibre GL + Deck.gl 9, filter by category/date, scrub chronological trips, run H3 nearby spatial radar queries, and stream live GPS updates over WebSockets.
- **Prediction & Counterfactual Studio (`/predict`):** Compute Top-K next-venue predictions, inspect 3D extruded H3 confidence towers and flight arcs, simulate counterfactual timestamps or teleported map origins, compare models side-by-side, inspect 37 live features, and submit accuracy feedback.
- **Mobility DNA Studio (`/insights`):** Decompose user check-in histories into a 7x24 circadian activity matrix, Shannon entropy predictability index, radius of gyration, and origin-destination transition flows.
- **Model Telemetry & Observability Dashboard (`/dashboard`):** Monitor offline accuracy benchmarks, live A/B routing statistics, p50/p95/p99 latency against a 300 ms SLA budget, feature drift (`PSI`/`TVD`), recent HTTP errors, and batch inference jobs.
- **Privacy & DPDP Governance Vault (`/privacy`):** Manage opt-in tracking and analytics consent, export pseudonymized CSVs, and execute Right-to-be-Forgotten cascading erasure (`DELETE /privacy/my-data`).

## Strictly Localhost Design Scope

The primary application (`frontend/` + `backend/` + `ml_models/`) is designed to run **strictly on localhost** with zero required external databases or container daemons:
- Persistence uses a local SQLite database (`backend/next_location.db`) configured in Write-Ahead Logging (WAL) mode via [session.py](../../backend/app/db/session.py).
- Prediction caching, sliding-window rate limiting, and latency telemetry run in-process in Python memory ([cache.py](../../backend/app/core/cache.py), [rate_limit.py](../../backend/app/core/rate_limit.py), [telemetry.py](../../backend/app/core/telemetry.py)).
- Optional external network calls are limited to non-blocking Open-Meteo weather warming ([weather.py](../../backend/app/services/weather.py)) and client-side OpenFreeMap/CartoDB basemap tiles ([mapStyles.js](../../frontend/src/components/map3d/mapStyles.js)).

## High-Level System Context

```mermaid
flowchart LR
    User["Browser User"] --> FE["React 18 + Vite UI (localhost:5173)"]
    FE -->|"HTTP / Fetch"| API["FastAPI ASGI Server (localhost:8000)"]
    FE -->|"WebSocket"| WS["WS Stream (/ws/location/{id})"]
    API --> Services["FeatureBuilder + ModelRegistry + Cache + RateLimiter"]
    Services --> ML["ml_models (v1.0 Markov, v2.0 Routine, v3.0 XGBoost+GRU)"]
    Services --> DB["SQLite WAL (backend/next_location.db)"]
    Services -.->|"Async background warmer"| Weather["Open-Meteo API"]
    FE -.->|"Vector / Raster tiles"| Tiles["OpenFreeMap / CartoDB"]
```

## Active vs. Secondary / Legacy Surfaces

| Directory | Role | Status |
| :--- | :--- | :--- |
| `frontend/` | Primary React 18 + Deck.gl web app | Active |
| `backend/` | Primary FastAPI + SQLite + Alembic API | Active |
| `ml_models/` | Pluggable adapters & `v3_ensemble` weights | Active |
| `scripts/` | Seeding, pipeline, accuracy, load & browser audits | Active |
| `report/` | Vue 3 single-file technical report viewer | Secondary (documentation) |
| `slides/` | Self-contained HTML & PDF presentation deck | Secondary (presentation) |
| `api/` & `web/` | Earlier Vercel/Postgres placeholder scaffold | Legacy (unused; tracked in [#22](https://github.com/AVISHJAIN9/next-location-prediction/issues/22)) |

Next: [02 — Repository Layout & Entry Points](02-repository-layout-and-entry-points.md)
