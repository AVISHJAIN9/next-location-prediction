---
id: contributing-roadmap
title: Contributing, Known Limitations & Roadmap
sidebar_position: 12
---

# 12 — Contributing, Known Limitations & Roadmap

## Developer Workflow

1. Clone the repository and materialize the 72 MB XGBoost artifact via Git LFS:
   ```bash
   git clone https://github.com/AVISHJAIN9/next-location-prediction.git
   cd next-location-prediction
   git lfs install && git lfs pull
   ```
2. Bootstrap the environment with `./start_dev.sh` (or manual steps in [03 — Local Setup](03-local-setup-and-runbooks.md)).
3. Create a feature branch referencing a GitHub issue (`N-0xx`), make minimal focused edits, and verify before opening a PR:
   - Backend: `backend/.venv/bin/pytest -v`
   - Frontend: `cd frontend && npx vitest run && npm run build`
   - Secret check: never commit `.env`, SQLite `.db*` files, or raw `data/` files.

## Known Architectural & Codebase Limitations

- **Access Control Gaps (M1):** Several prediction, history, WebSocket, and admin/system endpoints currently lack JWT authentication or admin checks ([#1](https://github.com/AVISHJAIN9/next-location-prediction/issues/1)–[#4](https://github.com/AVISHJAIN9/next-location-prediction/issues/4)).
- **Single-Node In-Memory State (M3):** `PredictionCache`, `RateLimiter`, `TelemetryStore`, `_batch_jobs`, and `_ab_enabled` live in process memory, preventing multi-worker horizontal scaling without shared storage ([#28](https://github.com/AVISHJAIN9/next-location-prediction/issues/28), [#29](https://github.com/AVISHJAIN9/next-location-prediction/issues/29), [#33](https://github.com/AVISHJAIN9/next-location-prediction/issues/33)).
- **ML Coverage & Training Provenance (M4):** `v3.0` covers 600 NYC/Tokyo venues (routing Bengaluru demo personas to popularity cold start until [#35](https://github.com/AVISHJAIN9/next-location-prediction/issues/35)), and model weights were trained externally rather than via in-repo training scripts ([#36](https://github.com/AVISHJAIN9/next-location-prediction/issues/36)).
- **Missing CI/CD & Governance Files (M6):** No `.github/workflows/`, Dockerfiles, or `CONTRIBUTING.md`/`SECURITY.md` files are present yet ([#53](https://github.com/AVISHJAIN9/next-location-prediction/issues/53), [#54](https://github.com/AVISHJAIN9/next-location-prediction/issues/54), [#63](https://github.com/AVISHJAIN9/next-location-prediction/issues/63)).

## Planned Features & Roadmap Trackers

All 64 scoped improvements from the codebase audit are organized into six GitHub milestones under the pinned master roadmap issue:

- **Master Roadmap (Pinned):** [#71 — `[Tracker] NextLoc Roadmap`](https://github.com/AVISHJAIN9/next-location-prediction/issues/71)

| Milestone | Scope | Tracker Issue |
| :--- | :--- | :--- |
| **M1 Security & Access Control** | Route auth, ownership, admin role, WS auth, secret fail-fast, rate-limit prefix fix, cookie auth, CORS, `DEMO_MODE`, auth matrix (`#1`–`#11`) | [#65 — `[Tracker] M1 Security & Access Control`](https://github.com/AVISHJAIN9/next-location-prediction/issues/65) |
| **M2 Correctness & Cleanup** | Command palette, history filters, Alembic drift guard, UI stale copy, real privacy preview, legacy removal, personalized WS, per-candidate SHAP (`#12`–`#27`) | [#66 — `[Tracker] M2 Correctness & Cleanup`](https://github.com/AVISHJAIN9/next-location-prediction/issues/66) |
| **M3 Reliability & Data** | Persistent batch jobs & runtime settings, SQL error-analysis aggregation, backend `/insights`, consent audit log, optional Redis & Postgres (`#28`–`#34`) | [#67 — `[Tracker] M3 Reliability & Data`](https://github.com/AVISHJAIN9/next-location-prediction/issues/67) |
| **M4 ML Upgrades** | Personalized OOV fallback, reproducible XGBoost/GRU training scripts, artifact manifests, real retraining, calibration, A/B significance, drift history (`#35`–`#42`) | [#68 — `[Tracker] M4 ML Upgrades`](https://github.com/AVISHJAIN9/next-location-prediction/issues/68) |
| **M5 Product Features** | Weather/transport what-if, NL explanations, multi-step plans, favorites/custom places, proactive banner, CSV/GPX import, admin UI, i18n, WCAG a11y, basemap fallback (`#43`–`#52`) | [#69 — `[Tracker] M5 Product Features`](https://github.com/AVISHJAIN9/next-location-prediction/issues/69) |
| **M6 DevOps, Testing & Governance** | GitHub Actions CI, Docker/Compose, lockfile & Dependabot, pre-commit, RTL/Playwright/coverage tests, OpenAPI sync, scheduled backups, Prometheus/Sentry, governance & deploy docs (`#53`–`#64`) | [#70 — `[Tracker] M6 DevOps, Testing & Governance`](https://github.com/AVISHJAIN9/next-location-prediction/issues/70) |

Back to [Handbook Index](README.md)
