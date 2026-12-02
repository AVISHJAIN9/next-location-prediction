# Section 17: Testing Strategy, Browser Audits & Quality Gates

> **In one sentence:** Verification spans **46** backend pytest checks, **5** frontend Vitest unit tests, a full **24,444**-row test accuracy check (`PASS` across all 7 models), automated Chrome Playwright desktop/mobile UI verification, and scriptable report consistency gates.

## 17.1 Verification Pyramid Across Stack Layers

NextLoc guards code changes across five progressively wider verification layers rather than relying on manual browser spot-checks alone:

| Verification Layer | Command Executed | Scope Covered | Latest Observed Result |
| :--- | :--- | :--- | :--- |
| **Backend API & ML Unit Suite** | `backend/.venv/bin/pytest backend/tests -q` | Auth JWT, feature builder 30-key check, leakage-free `feature_store`, drift baselines, A/B routing, consent/purge routes | **46 passed, 3 warnings** in `28.77 s` (`docs/evidence/pytest_full.txt`) `[measured by us]` |
| **Frontend Component & Analytics Tests** | `cd frontend && npx vitest run` | Client-side mobility analytics helpers (`Shannon` entropy, predictability bounds, circadian binning) | **5 passed** (`docs/evidence/vitest.txt`) `[measured by us]` |
| **Production Asset Build** | `cd frontend && npm run build` | Vite bundler, tree-shaking, lazy chunk splitting | **Clean build**; initial entry `92.68 kB` (`27.47 kB` gzip) (`docs/evidence/frontend_build.txt`) `[measured by us]` |
| **Full Test Accuracy Parity** | `backend/.venv/bin/python scripts/verify_model_accuracy.py` | End-to-end DB + `build_features` + `EnsembleLocationPredictor` over all **24,444** test rows | **`PASS - ALL METRICS VERIFIED`** in `41.0 s` (`docs/evidence/verify_model_accuracy.txt`) `[measured by us]` |
| **Live Browser E2E Verification** | Chrome Playwright script across desktop `1440×900` & mobile `375×812` | Login (`NYC_10`, `TKY_1`, cold-start demo), `/predict`, `/map`, `/insights`, `/dashboard`, `/privacy`, WebGL HUD & console error monitoring | **0 console errors**, **0 page errors** (`docs/evidence/phase0_playwright.txt`) `[measured by us]` |

## 17.2 Automated Report & Presentation Consistency Gates

Documentation quality itself is tested programmatically so prose, charts, tooltips, and slides cannot drift out of sync with measured artifacts:

- **Numerical Provenance Auditor (`scripts/check_report_numbers.py`):** Scans markdown content, JSON chart payloads, and slide decks for numeric claims, verifying consistency against `docs/CLAIM_LEDGER.md` and forbidding fabricated claims, absolute machine paths, secrets, or stale baseline references.
- **Technical Gate Suite (`scripts/report_gates.py`):** Validates every section against minimum word-count floors (`S0 >= 250`, `S1/S3/S20/S21 >= 400`, `S15 >= 5,000`, all other sections `>= 700`), banned filler words, sentence/phrase duplication ceiling (`< 3%`), `In one sentence` / `Key takeaways` / `What could go wrong` / `Evidence` structure, offline zero-network HTML rendering, zero `horizontal` overflow across `1440px`, `768px`, and `375px` viewports, WCAG AA text contrast (`>= 4.5:1`), and `< 10 MB` single-file size limits.

## 17.3 Leakage Guards, Concurrency Stress & Defect Triage Loop

Every verified regression bug encountered during reconstruction received a permanent regression guard inside `backend/tests/` or `scripts/`. First, `test_feature_store_leakage.py` explicitly writes a synthetic `split='val'` check-in row into a sandboxed test database session, invokes the `feature_store` rebuild pipeline, and verifies that training-only venue popularity and user count matrices remain numerically unchanged (`assert split == 'train'`). Second, `test_features.py` asserts exact `len(context_features) == 30` contract compliance so helper fields added for `LocationGRU` (`recent_history`, `current_timestamp`) never leak unexpectedly into public JSON serialization.

Third, `test_drift_monitor.py` compares endpoint `GET /system/drift` metrics (`PSI`, `TVD`, and unseen-place rates) against direct vectorized NumPy recomputations over NYC and Tokyo training baselines. Finally, browser E2E audits (`docs/evidence/phase0_playwright.txt`) log in sequentially as both NYC (`NYC_10`) and Tokyo (`TKY_1`) real users, confirm city-specific camera anchoring (`NYC-3D` vs `TKY-3D`), inspect live ranked venues plus TreeSHAP waterfalls, navigate `/map` 3D canvases, and confirm zero browser console errors and zero uncaught page exceptions across the full run `[measured by us]`.

![NextLoc Multi-Layer Verification Pyramid & Gate Coverage](fig:diag-qa-pyramid)

## 17.4 Continuous Gate Workflow (`scripts/check_all.sh`)

To guarantee that iterative frontend edits, backend security patches, or report updates never break upstream assurances silently, `scripts/check_all.sh` chains four deterministic checks sequentially: (1) backend `pytest` (`46 passed`), (2) frontend `vitest` (`5 passed`) + clean production `vite build`, (3) end-to-end 24,444-row benchmark accuracy reproduction via `scripts/verify_model_accuracy.py` (`PASS` across all 7 rows), and (4) automated report and presentation verification via `scripts/check_report_numbers.py` + `scripts/report_gates.py`. Any regression exceeding `1.0 pp` on Top-K accuracy, introducing unverified numeric claims, breaking offline report rendering, leaking console errors in Playwright, or inflating bundle budgets halts the pipeline with explicit diagnostic output and saved log artifacts inside `docs/evidence/` `[measured by us]`.

## 17.5 Interpreting Warnings & Maintaining Clean Test Isolation

Honest verification reports warnings alongside pass counts rather than hiding noisy logs. Running `backend/.venv/bin/pytest backend/tests -q` consistently prints **`46 passed, 3 warnings in 28.77s`** (`docs/evidence/pytest_full.txt` `[measured by us]`), where minor library deprecation notices from underlying packages do not affect runtime correctness. Crucially, `backend/tests/conftest.py` isolates test mutations onto clean temporary SQLite fixtures so running `POST /checkin`, `DELETE /privacy/my-data`, or synthetic `split='val'` leakage assertions inside tests never alters the production `231,796`-row curated database under `data/nextloc.db`. Similarly, frontend `vitest run` executes fast DOM-less utility verification (`5 passed` `[measured by us]`) directly against pure JavaScript modules inside `mobilityAnalytics.js`, keeping regression feedback under `3` seconds during active UI edits.

### Key takeaways

- Every claim in NextLoc traces downward through executable scripts (`pytest`, `vitest`, `verify_model_accuracy.py`, `build_analysis.py`, Playwright checks).
- Train-only leakage tests explicitly insert dummy validation check-ins to confirm venue popularity counters remain mathematically unchanged `[measured by us]`.
- Automated Playwright checks monitor browser console errors, page exceptions, and GPU WebGL lifecycle stability continuously during route transitions.

### What could go wrong

- **Running `pytest` against a missing raw DB copy or rate-limited HTTP loop:** Backend tests run cleanly against an isolated test DB session; Playwright flows sequentially signing into many accounts inside `60 s` must pace logins cleanly below the `20 req/min` auth limiter.

### Evidence

- Full test logs preserved verbatim: `docs/evidence/pytest_full.txt`, `docs/evidence/vitest.txt`, `docs/evidence/frontend_build.txt`, `docs/evidence/verify_model_accuracy.txt`, `docs/evidence/phase0_playwright.txt`.
- Combined gate runner: `scripts/check_all.sh`.
