# Section 19: Engineering Roles, Workflow & Traceable Verification

> **In one sentence:** NextLoc progressed through sequenced, commit-verified engineering milestones spanning raw corpus reconstruction, forensic feature recovery, full-test ML parity, stack optimization, interactive UI polish, and automated documentation gating.

## 19.1 Chronological Workstream & Milestone Breakdown

Rather than building disconnected prototype scripts, every engineering subsystem landed under version-controlled checkpoints validated against failing baseline checks before moving forward:

| Workstream Phase | Core Deliverables Completed | Verification Milestone |
| :--- | :--- | :--- |
| **1. Raw Foursquare Acquisition & Split Reconstruction** | Validated `227,428` NYC + `573,703` Tokyo raw files; built `scripts/import_foursquare_subset.py`; reproduced exact `231,796` check-in / `2,682` user / `600` venue population and `181,666 / 23,004 / 24,444` chronological split counts | Byte-for-byte count parity on `data/nextloc.db` `[measured by us]` |
| **2. Forensic Feature Engineering Recovery** | Extracted split boundaries from `xgb_model.ubj` (`scripts/feature_probe.py`); fixed `cat`, `time_bucket`, `-1`/`600` padding, minute/km units, local timezone offsets, and inclusive `visits_last_24h` inside `ml_models/features_v3.py` | Eliminated `6.51 pp` validation leakage & aligned `XGBoost` parity `[measured by us]` |
| **3. Feature Store, Cold-Start & Drift Realignment** | Replaced legacy Bengaluru defaults with train-only `12,665`-entry `feature_store`; built per-city `places_meta.csv` fallbacks and NYC/TKY `PSI`/`TVD` baselines | Runtime `split='train'` assertions + leakage tests pass (`46 passed`) `[measured by us]` |
| **4. End-to-End 24,444-Row Benchmark & Adapter Fix** | Fixed inner Markov blend (`0.4 * trans + 0.6 * user`) at `ensemble_adapter.py:278`; ran `scripts/verify_model_accuracy.py` & `scripts/build_analysis.py` (`a01..a12`) | All 7 models passed within `< 0.55 pp` of notebook baseline `[measured by us]` |
| **5. Backend Hardening & Frontend Optimization** | Added WAL + `30 s` timeout + `DB_BUSY` 503 handler; split Vite chunks (`529 kB → 92.68 kB` entry JS); fixed `WEBGL_lose_context` disposal & Tokyo HUD synchronization | `vitest` (`5 passed`), Chrome E2E (`0` errors) `[measured by us]` |
| **6. Report, Slides & Consistency Gates** | Built single-file Vue-docs Report (`40+` figures), `15`-slide Deck + `6` backups + Presenter Guide + Landing Hub under `report_gates.py` & Examiner checks | Offline verification, contrast, responsive & numerical checks `[measured by us]` |

## 19.2 Truthfulness & Evidence Discipline

Across every phase, claims follow strict audit conventions tracked in `docs/CLAIM_LEDGER.md`:

- **Separate Provenance Labels:** Every quantitative number displays either `[measured by us]` (reproduced locally on current code/DB) or `[reported by notebook]` (recorded upstream in `ml_models/artifacts/v3_ensemble/results_table.csv`).
- **Transparent Failures Before Fixes:** When earlier `verify_model_accuracy.py` or Playwright audits uncovered real bugs (`Markov+User` weighting discrepancy, UTC offset mismatch, `WEBGL` disposal leak, `context_features` 30-key violation), those root causes were recorded inside `docs/PERFORMANCE_DIAGNOSIS.md` and `docs/CLAIM_LEDGER.md` instead of hiding failures behind mocked numbers.

## 19.3 Code Ownership Matrix Across Repository Directories

Maintaining strict boundaries between model inference, data preparation, backend routing, frontend visualization, and verification scripts kept cross-cutting debugging fast throughout the six engineering milestones:

| Repository Module | Primary Ownership Scope | Cross-Cutting Verification Guard |
| :--- | :--- | :--- |
| `scripts/import_foursquare_subset.py` & `scripts/db_backup.py` | Raw corpus filtering (`801,131 → 231,796`), prefix ID normalization (`NYC_`, `TKY_`), chronological splitting, DB snapshots | Exact count parity (`2,682 / 181,666 / 23,004 / 24,444`) `[measured by us]` |
| `ml_models/features_v3.py` & `ml_models/ensemble_adapter.py` | Forensic 22-feature schema, 73 canonical slots, GRU embedding alignment, Markov+User blend weights | `verify_model_accuracy.py` (`<= 0.54 pp` error on all 7 models) `[measured by us]` |
| `backend/app/` (`api/`, `services/`, `db/`, `core/`) | FastAPI routes, WAL pooling, auth JWT/HMAC caching, drift/telemetry API caches, WebSocket singleton | `pytest backend/tests` (`46 passed`) & `docs/openapi.json` `[measured by us]` |
| `frontend/src/` (`pages/`, `components/`, `context/`, `utils/`) | React 18 lazy routes, Deck.gl/MapLibre 3D HUD & WebGL cleanup, Mobility DNA charts, Command Palette (`⌘K`) | `vitest` (`5 passed`), Vite chunk check (`92.68 kB` entry JS), Playwright `[measured by us]` |
| `report/`, `slides/`, `landing/`, `scripts/report_gates.py` | Empirical `build_analysis.py`, Vue-docs interactive report, 15-slide deck + backups, Examiner test gates | Automated consistency, link, contrast, mobile & offline gates `[measured by us]` |

![Six-Milestone Chronological Engineering & Verification Workflow](fig:diag-milestone-timeline)

## 19.4 Engineering Collaboration Principles & Audit Discipline

Three day-to-day workflows shaped every commit inside the NextLoc repository (`phase 0 done` through `phase 8 done`). First, **evidence-first bug triage:** whenever reproduced model accuracy deviated from notebook baselines—such as early `XGBoost` Acc@1 drops caused by UTC conversion bugs, wrong Markov blend signs (`0.4` vs `0.6`), or `context_features` schema mismatches—fixes landed only after automated threshold probes (`feature_probe.py`) or live SQLite trace diffs verified root cause in code rather than tuning thresholds blindly. Second, **small verifiable git checkpoints:** every logical milestone (data import, forensic features, backend hardening, UI Polish, empirical A1–A12 analyses, slide deck, report build, quality gates, cleanup) landed cleanly in an atomic commit so faulty changes could be inspected or reverted without risking working demo readiness.

Third, **unified provenance across UI, Report, and Slides:** instead of letting technical reports quote stale draft numbers while React charts pulled separate JSON constants, `docs/CLAIM_LEDGER.md` and `report/src/data/*.json` acted as the single machine-readable source feeding scripts, interactive report visualizers, 15-slide visual assets, and mechanical gate assertions (`check_report_numbers.py`). Contributors filling final academic attribution rows in team presentations should cite these exact verified milestones without overstating unimplemented cloud features `[measured by us]`.

## 19.5 Documentation & Presentation Artifact Engineering Standards

Beyond runtime FastAPI and React features, constructing the verifiable NextLoc presentation package (`Report :5180`, `Slides :5181`, `Guide :5181/guide.html`, and `Landing :5190`) followed strict reproducibility controls matching production software rigor. First, script-driven extraction (`scripts/build_analysis.py` running streamed `1,000`-row batches with deterministic `seed=42` over all `24,444` test and `23,004` validation rows) eliminated hand-copied spreadsheet figures. Second, headless Playwright capture scripts (`scripts/capture_screenshots.py`) extracted real DOM bounding-box coordinates (`getBoundingClientRect()`) directly from live `:5173` pages before rendering numbered annotation badges onto WebP outputs—preventing hand-drawn callouts from pointing at stale or unimplemented UI buttons. Third, building single-file offline bundles (`vite-plugin-singlefile` plus inline Base64 WebP media and vanilla JS) ensures every portal loads cleanly with network access disabled inside strict academic evaluation rooms without external CDN dependencies. By archiving raw command transcripts under `docs/evidence/` alongside every phase commit, future team members or external reviewers can inspect test counts (`46` pytest, `5` vitest), verified `24,444`-row inference outputs (`PASS` in `41.0 s`), Vite bundle chunk sizes (`92.68 kB` entry JS), automated Chrome Playwright verification traces (`0` console errors), and empirical latency budgets (`16.60 ms` p50 without SHAP), and complete slide-deck presenter scripts across all fifteen slides plus six backup sheets without relying on stale draft documents, fragile external CDNs, unverified anecdotes, or brittle manual shortcuts during faculty defense evaluations `[measured by us]`.

### Key takeaways

- Structured milestone commits turned opaque pre-trained artifacts into a bit-verified, inspectable localhost system.
- Forensic alignment (local timezones, alphabetical 73-slot encoding, blend sign, train-only assertions) delivered larger real-world reliability gains than adding architectural complexity.
- Separating measured vs notebook-reported baselines ensures honest evaluation during academic review.

### What could go wrong

- **Conflating legacy prototype behavior with v3.0 truth:** Early docs (`DECISIONS.md`) mention historical prototype configurations; always treat `docs/CLAIM_LEDGER.md` and `ml_models/artifacts/v3_ensemble/` as current ground truth.

### Evidence

- Repository commit history checkpoints (`phase 0 done`, `phase 1 done`, sequential deliverables).
- Master truth & diagnostic records: `docs/CLAIM_LEDGER.md` and `docs/PERFORMANCE_DIAGNOSIS.md`.
