# Section 18: Localhost Deployment, Monitoring & Model Operations

> **In one sentence:** NextLoc launches cleanly offline via one-command local orchestrators (`start_dev.sh`, `scripts/demo_all.sh`), supports zero-downtime adapter hot-swaps (`POST /admin/model-version`), detects temporal/category shifts (`PSI`/`TVD` on `GET /system/drift`), and snapshots SQLite via `scripts/db_backup.py`.

## 18.1 Local Multi-Portal Orchestration (`demo_all.sh` / `demo_stop.sh`)

To eliminate brittle terminal handoffs during live faculty demonstrations, NextLoc pairs application processes with documentation portals under deterministic localhost ports:

| Port | Service / Deliverable | Technology | Startup / Readiness Probe |
| :--- | :--- | :--- | :--- |
| `8000` | NextLoc REST + WebSocket API & v3.0 Ensemble | FastAPI / Uvicorn + PyTorch + XGBoost | `GET /health` returns HTTP `200` + pre-warmed status |
| `5173` | NextLoc Interactive Web Workbench | React 18 / Vite + MapLibre GL | HTTP `200` on `/` serving SPA shell |
| `5180` | Vue-Docs Technical Report Website | Single-file `report/dist/NextLoc_Report.html` | Static localhost Python HTTP server |
| `5181` | Interactive 15-Slide Presentation + Guide | Single-file `slides/index.html` + `slides/guide.html` | Static localhost Python HTTP server |
| `5190` | Unified Live Demo Landing Hub | Static `landing/index.html` with live health checks | Polls `:8000/health`, `:5173`, `:5180`, `:5181` |

Running `bash scripts/demo_all.sh` cleans stale port locks safely, starts all four local processes into log streams, polls readiness endpoints until every service reports HTTP `200`, and opens the showcase workspace; `bash scripts/demo_stop.sh` cleanly reaps all tracked PIDs and sockets.

## 18.2 Drift Monitoring (`PSI` / `TVD`) & Model Ops Controls

Production mobility distributions drift over seasons, holidays, or onboarding cohorts. NextLoc compares rolling check-in windows directly against precomputed train baselines (`drift_baselines`) via two complementary metrics exposed by `GET /system/drift`:

1. **Population Stability Index (`PSI`):** Measures histogram shift across the 24 hourly local-time bins (`train` baseline vs recent window), flagging warning alerts when hour density redistributes markedly.
2. **Total Variation Distance (`TVD`) & Unseen Place Rate:** Measures shifts across the `70` venue categories and monitors the fraction of incoming check-ins falling outside the trained 600-venue vocabulary—preventing silent degradation before cold-start fallbacks spike.

Operators inspect drift gauges and error slices inside `/dashboard` (`Drift & Errors` tab) or switch active runtime models immediately inside `Model Ops & Batch` (`POST /admin/model-version` switching between `v1.0` Baseline, `v2.0` Markov, and `v3.0` Ensemble), trigger idempotent `feature_store` rebuilds (`POST /admin/retrain-trigger`), and run CSV/array batch scoring (`POST /predict/batch`).

## 18.3 Backup, Recovery & Low-Disk Stewardship

Running deep ML libraries alongside Node/Python build toolchains on constrained laptops demands disciplined disk management (`scripts/db_backup.py` + `.gitignore` rules ignoring raw/processed Foursquare archives). Database backups copy `data/nextloc.db` safely prior to maintenance operations, while final packaging builds self-contained HTML assets (`< 10 MB` report, `< 8 MB` slide deck) before deleting temporary `node_modules` and bundler caches.

## 18.4 Single-File Portability & Cold-Start Startup Sequence

Academic faculty evaluations require launching every component offline inside a clean browser without live build pipelines, CDN stylesheets, or package registries. Both static documentation deliverables (`report/dist/NextLoc_Report.html` on port `5180` and `slides/index.html` on port `5181`) bundle scripts, styles, mathematical formatting, vector charts, and compressed WebP screenshots inline into monolithic HTML artifacts alongside A4 printable PDF archives (`NextLoc_Report.pdf`, `NextLoc_Slides.pdf`, `NextLoc_Backups.pdf`, `Presenter_Script.pdf`).

Inside `scripts/demo_all.sh`, startup proceeds in four verified phases: (1) clean termination of orphaned uvicorn/vite/python processes via `demo_stop.sh`; (2) database pre-check verifying `data/nextloc.db` existence alongside cold backup verification (`scripts/db_backup.py`); (3) asynchronous boot of FastAPI `:8000` and Vite `:5173` plus Python `http.server` documentation instances on `:5180`, `:5181`, and `:5190`, polling `/health` until Uvicorn reports pre-warmed status; and (4) launching clean browser tabs pointed directly at the live prediction studio (`:5173`), interactive technical report (`:5180`), and 15-slide presentation deck (`:5181`). Operators can shut down every daemon cleanly at demo completion with a single `bash scripts/demo_stop.sh` invocation.

![Localhost Multi-Portal Deployment Topology (:5173, :8000, :5180, :5181, :5190)](fig:diag-deploy-topology)

## 18.5 Operational Troubleshooting & Recovery Playbook

Localhost demonstrations occasionally encounter environmental edge cases even with zero container dependencies. If FastAPI returns `DB_BUSY (503)` under parallel load scripts, operators verify that no zombie shell processes remain locked onto `data/nextloc.db` by running `bash scripts/demo_stop.sh`, checking `PRAGMA wal_checkpoint(TRUNCATE)` if needed, and restarting via `demo_all.sh`. If interactive Prediction Studio views show muted cold-start fallbacks (`COLD START` badge) unexpectedly, inspect active account headers: local demo personas (`1–5`, seeded around Bengaluru) intentionally trigger out-of-coverage fallbacks, whereas `NYC_10` (`user_id=6`) and `TKY_1` (`user_id=657`) query the calibrated `v3_ensemble` predictor directly. Finally, whenever batch test demos mutate `check_ins`, `feedback`, or `user_consents` during rehearsal, executing `scripts/db_backup.py` restore checkpoints resets `231,796` curated rows cleanly before evaluation.

### Key takeaways

- Localhost startup and shutdown scripts eliminate multi-terminal ceremony while polling explicit readiness endpoints.
- Live adapter swaps (`v1.0`/`v2.0`/`v3.0`) and `feature_store` rebuilds execute cleanly without restarting FastAPI or mutating frozen `.ubj`/`.pt` weights.
- `PSI` and `TVD` drift checks surface subtle unseen-venue shifts immediately inside `/dashboard`.

### What could go wrong

- **Stale background PIDs occupying ports `8000` or `5173`:** Unclean terminal exits can leave zombie Python or Vite listeners bound to sockets; `scripts/demo_stop.sh` explicitly reaps existing PID files and verifies freed ports before `demo_all.sh` restarts them.

### Evidence

- Orchestration scripts: `start_dev.sh`, `scripts/demo_all.sh`, `scripts/demo_stop.sh`, `scripts/db_backup.py`.
- Model operations & drift routes: `backend/app/api/routes/health.py`, `backend/app/services/drift_monitor.py`, `backend/app/services/model_registry.py`.
