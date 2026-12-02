---
id: handbook-index
title: NextLoc Developer & Reviewer Handbook
sidebar_position: 0
---

# NextLoc Developer & Reviewer Handbook

Welcome to the engineering handbook for **NextLoc (Next Location Prediction Platform)**. This 12-part guide is written for new developers, technical reviewers, and evaluators who want a complete, code-verified understanding of how the platform works, how to run it locally, and where known limitations live.

## Reading Paths by Audience

- **New Developers:** Start with [01 — Overview & Scope](01-overview-and-scope.md), [02 — Repository Layout](02-repository-layout-and-entry-points.md), [03 — Local Setup](03-local-setup-and-runbooks.md), and [05 — Backend API](05-backend-api-and-services.md).
- **Reviewers & Auditors:** Read [04 — System Architecture](04-system-architecture-and-data-flow.md), [06 — Database Schema](06-database-schema-migrations-and-seeding.md), [09 — Security, Privacy & DPDP](09-security-privacy-and-compliance.md), and [12 — Contributing, Limitations & Roadmap](12-contributing-limitations-roadmap.md).
- **ML & Evaluation Reviewers:** Focus on [07 — ML Pipeline & Evaluation](07-ml-pipeline-models-and-evaluation.md), [10 — Testing & Audits](10-testing-verification-and-audits.md), and [11 — Report, Slides & Ops Scripts](11-report-slides-and-ops-scripts.md).

## Handbook Contents

| Part | Topic | Summary |
| :---: | :--- | :--- |
| **01** | [Overview, Audience & Architectural Scope](01-overview-and-scope.md) | Product purpose, localhost SQLite WAL design, active vs. legacy components |
| **02** | [Repository Layout & Entry Points](02-repository-layout-and-entry-points.md) | Directory map, frontend/backend/ML/report entry points |
| **03** | [Local Setup, Env Vars & Runbooks](03-local-setup-and-runbooks.md) | Prerequisites, 1-click scripts, manual service setup, environment matrix |
| **04** | [System Architecture & End-to-End Data Flow](04-system-architecture-and-data-flow.md) | Request lifecycle, prediction/check-in/WebSocket sequence diagrams |
| **05** | [Backend API, Routers & Core Services](05-backend-api-and-services.md) | FastAPI routers, 30 endpoints, middleware, caching, rate limiting, weather |
| **06** | [Database Schema, Migrations & Seeding](06-database-schema-migrations-and-seeding.md) | 9 SQLAlchemy tables, WAL PRAGMAs, Alembic migrations, seeding & Foursquare ingest |
| **07** | [ML Pipeline, Models & Evaluation](07-ml-pipeline-models-and-evaluation.md) | `v1.0`/`v2.0`/`v3.0` adapters, 37 features, TreeSHAP, cold-start, drift |
| **08** | [Frontend Architecture, Pages & 3D Map Engine](08-frontend-architecture-and-ui-guide.md) | React 18 routes, contexts, MapLibre + Deck.gl 9, Mobility DNA analytics |
| **09** | [Security, Privacy & DPDP Compliance](09-security-privacy-and-compliance.md) | Auth, bcrypt/HMAC cache, DPDP consent gate, audit findings & M1 remediation |
| **10** | [Testing, Verification & Audits](10-testing-verification-and-audits.md) | Pytest, Vitest, Playwright browser audits, load testing, evidence artifacts |
| **11** | [Report App, Slides & Ops Scripts](11-report-slides-and-ops-scripts.md) | Vue 3 single-file report, offline slide deck, DB maintenance utilities |
| **12** | [Contributing, Limitations & Roadmap](12-contributing-limitations-roadmap.md) | Workflow, known gaps, and planned roadmap linked to GitHub trackers |

## Documentation Gaps

- **In-Repo Model Training Scripts:** `NOT FOUND IN CODE` — `ml_models/artifacts/v3_ensemble/xgb_model.ubj` and `gru_model.pt` were trained externally via Kaggle handoff (`exports/kaggle_handoff/`); in-repo training scripts are tracked under [#36](https://github.com/AVISHJAIN9/next-location-prediction/issues/36).
- **CI/CD & Container Definitions:** `NOT FOUND IN CODE` — `.github/workflows/` and `Dockerfile`/`docker-compose.yml` do not exist yet; tracked under [#53](https://github.com/AVISHJAIN9/next-location-prediction/issues/53) and [#54](https://github.com/AVISHJAIN9/next-location-prediction/issues/54).
