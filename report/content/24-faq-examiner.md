# Section 24: Examiner Viva Q&A Bank (36 Questions & Direct Answers)

> **In one sentence:** These **36 sharp examiner questions** provide direct, evidence-backed answers covering dataset reconstruction, model architecture trade-offs, mathematical formulas, feature parity proofs, backend hardening, privacy governance, and honest limitations.

## 24.1 Data, Problem Framing & Reproducibility

**Q1. How much raw data did you start with, and why keep only 231,796 rows?**
Raw Foursquare TSMC2014 contains **801,131** rows (`227,428` NYC + `573,703` Tokyo). Filtering strictly to the **600** target venues (`300` per city) and **2,682** active users indexed in `ml_models/artifacts/v3_ensemble/place_index.json` yields **231,796** check-ins (**35,577** NYC / **196,219** Tokyo) `[measured by us]`.

**Q2. How did you avoid Foursquare user ID collisions across NYC and Tokyo?**
Both city files reuse numeric IDs (`10` exists separately in NYC and Tokyo). `scripts/import_foursquare_subset.py` prepends city prefixes (`NYC_10`, `TKY_1`), reproducing all `2,682` `user_to_idx` keys verbatim `[measured by us]`.

**Q3. Why are `2,682 + 181,666 + 23,004 + 24,444 = 231,796`—what is the `2,682` bucket?**
Each user's chronologically first check-in ($t=0$) has no preceding check-in to predict *from*, so it acts as a `seed` origin anchor (`2,682` rows = `1` per user), leaving `229,114` transitions sliced `80% / 10% / 10%` per user into `181,666` train / `23,004` val / `24,444` test `[measured by us]`.

**Q4. Did you remove consecutive identical check-ins?**
No. Empirical testing confirmed no consecutive dedupe was applied before training; **24.33%** (`5,948 / 24,444`) of test transitions immediately repeat the same venue `[measured by us]`.

**Q5. How do you guarantee validation/test rows never leak into `user_*` features?**
SQLite `feature_store` (**12,665** rows `[measured by us]`) filters strictly on `split = 'train'` enforced by a runtime `assert` inside the rebuild script, and an automated pytest inserts a synthetic `split='val'` row and verifies venue popularity counts stay byte-identical `[measured by us]`.

**Q6. What happens if leakage occurs on user summary statistics?**
As verified in `ml_models/features_v3.py`, leaking validation/test rows into `user_total_visits`/`user_top_place` drops solo XGBoost Acc@1 from **`0.3533`** down to **`0.2903`** (`-6.51 pp` distortion `[measured by us]`).

**Q7. Why convert UTC timestamps to local time using `timezoneOffset`?**
UTC puts Tokyo midday (`15:00 JST`) at `06:00 UTC` (early morning). Tree dumps in `xgb_model.ubj` split on local commute boundaries and weekend flags (`NYC 23.15%` vs `Tokyo 29.60%` weekend `[measured by us]`).

## 24.2 Model Architecture, Equations & Ablations

**Q8. Write the exact NextLoc ensemble prediction equation.**
$\mathbf{p}_{\text{ens}} = 0.20\,\mathbf{p}_{\text{xgb}} + 0.20\,\mathbf{p}_{\text{gru}} + 0.60\,\mathbf{p}_{\text{mu}}$, where $\mathbf{p}_{\text{mu}} = 0.40\,\mathbf{P}_{\text{trans}}[p_t, :] + 0.60\,\mathbf{P}_{\text{user}}[u, :]$ `[measured by us]`.

**Q9. How big are the serialized models inside `v3_ensemble`?**
`xgb_model.ubj` holds **`34,800` trees** (`58` rounds × `600` classes, `75,578,199` bytes); `LocationGRU` holds **`200,040` parameters** (`803,629` bytes); `markov_user_tables.npz` (`1,069,122` bytes) stores `(600,600)` transitions, `(2682,600)` user counts, and `(600,)` global popularity `[measured by us]`.

**Q10. Why does `XGBoost` outperform `Markov+User` on `Acc@1` (`35.00%` vs `33.16%`) yet lose cleanly on `Acc@5` (`63.59%` vs `68.15%`)?**
Tree splits sharpen top-1 classification using `user_top_place` (gain `21.043`), coordinates (`lon` `14.389`, `lat` `13.679`), and time buckets (`[measured by us]`), whereas Laplace-smoothed `user_freq` preserves smooth density across all previously visited candidate destinations at ranks `2–10`.

**Q11. Wait—`Ens(XGB+GRU)` hits `36.65% Acc@1` while Final 3-Way gets `36.56%`. Why include `Markov+User`?**
Trading just `-0.09 pp` at rank 1 gains **`+2.47 pp Acc@5`** (`66.81% → 69.28%`), **`+3.22 pp Acc@10`** (`75.79% → 79.01%`), and **`+0.0086 MRR`** (`0.5032 → 0.5118`) `[measured by us]`, improving top-5/top-10 recommendation carousels dramatically.

**Q12. Were the `[0.2, 0.2, 0.6]` weights tuned on the test set?**
No. Those delivered weights match the pre-existing `model_meta.json` config. Checking a 66-point simplex grid across the held-out `23,004`-row validation split finds `[0.2, 0.2, 0.6]` gives **`0.6990` Val Acc@5** and **`0.7931` Val Acc@10**, vs max `0.6991` Val Acc@5 at `[0.2, 0.3, 0.5]` (`0.01 pp` difference `[measured by us]`).

**Q13. What padding values differentiate `XGBoost` vs `LocationGRU`?**
For missing lag positions, `XGBoost` pads `prev_place_1..3` with **`-1`** (verified via `-0.5` tree splits), while `LocationGRU` pads missing prefix slots in its `10`-step window with **`600`** (`place`), **`24`** (`hour`), and **`7`** (`dow`) `[measured by us]`.

**Q14. What are exact `LocationGRU` layer sizes?**
Concatenated embeddings `pe(601→64) + he(25→16) + de(8→8) = 88` feed `GRU(88 → 128)` (`83,712` params) followed by `Linear(128 → 600)` (`77,400` params), totaling `200,040` weights `[measured by us]`.

**Q15. Why do XGBoost features sum to `22` while backend context payloads check `30` keys?**
`ml_models/features_v3.py` defines the exact `22` numeric array inputs required by `xgb_model.ubj`; `backend/app/services/feature_builder.py` returns a `30`-key `context_features` dictionary containing both numeric features and UI telemetry metadata checked by `test_features.py`.

## 24.3 Error Analysis, Calibration & Limitations

**Q16. Why does NYC (`47.67% Acc@1`) beat Tokyo (`34.47% Acc@1`) by `+13.20 pp`?**
Curated NYC users hold smaller median venue portfolios (`25.0` vs `62.0` median curated visits per user `[measured by us]`) concentrated around fewer distinct venues, whereas Tokyo's denser commuter rail interchanges spread rank-1 choices across overlapping stations.

**Q17. What is your `82.81%` oracle ceiling claim?**
Only **`82.81%`** (`20,242 / 24,444`) of test target venues appeared inside that user's training history (`a03_revisit_analysis.json` `[measured by us]`). Any memorization baseline using only user history cannot exceed `82.81%` at any rank $K$.

**Q18. How poorly does the system perform when a user visits a brand-new place?**
On the **3,924** brand-new test targets (`16.05%`), ensemble accuracy collapses to **`0.51% Acc@1`** and **`5.56% Acc@5`** `[measured by us]` because `user_freq` gives zero weight to unvisited venues.

**Q19. Which real venue category is easiest vs hardest among top-10 test categories?**
`Home (private)` achieves **`77.46% Acc@1 / 98.45% Acc@5`** (`386` rows), whereas `Electronics Store` hits **`6.82% Acc@1 / 45.99% Acc@5`** (`748` rows) due to densely packed adjacent stores sharing identical commute times `[measured by us]`.

**Q20. Is your model over-confident or under-confident?**
Slightly under-confident in mid-confidence bins (`ECE = 0.0562`, mean predicted probability **`0.3100`** vs actual top-1 accuracy **`0.3656`** `[measured by us]`), because convex probability averaging across three distinct branches compresses peak probabilities unless all three agree strongly.

**Q21. What happens if a live user registers in Bengaluru or clicks outside NYC/Tokyo?**
Out-of-coverage users trigger explicit `is_cold_start = true` mode, returning ranked global/city popularity fallback venues and showing a prominent `COLD START` banner in `/predict` rather than pretending contextual accuracy `[measured by us]`.

**Q22. Why not deploy NextLoc as open-world 100,000-venue classification?**
`xgb_model.ubj` builds one decision-tree ensemble per class (`58 × 600 = 34,800` trees = `75.6 MB`); scaling one-vs-all boosted trees linearly to `100,000` classes would require `~12.5 GB` RAM. Open-world coverage requires two-stage H3 retrieval + reranking (Section 21).

## 24.4 Latency, Backend, Frontend & Verification

**Q23. How fast is a live `POST /predict` call, with and without TreeSHAP?**
Over 100 warm runs: **`16.60 ms`** p50 (`17.17 ms` p95) without SHAP (`XGBoost 14.47 ms`, `Feature build 1.61 ms`, `GRU 0.49 ms`, `Markov 0.01 ms`), versus **`225.96 ms`** p50 (`253.06 ms` p95) when TreeSHAP (`209.37 ms` p50) is requested on demand `[measured by us]`.

**Q24. How did you cut `/predict` tail latency from `1,093 ms` to under `20 ms`?**
Diagnosed a synchronous `httpx.Client` external weather API call inside `feature_builder.build()`, replaced it with an instant non-blocking cache fallback (`PERFORMANCE_DIAGNOSIS.md`), eliminating `1+ s` timeouts.

**Q25. Why did `/auth/login` previously take `401 ms` and now take `3.7 ms`?**
Repeat demo switches re-ran high-round password hashing on a synchronous thread; adding an in-memory verified hash `TTLCache` cut repeat login latency by `108×` to `3.7 ms` p50 (`PERFORMANCE_DIAGNOSIS.md`).

**Q26. How do you prevent SQLite "database is locked" crashes during simultaneous polling?**
Enabling `PRAGMA journal_mode=WAL`, setting `PRAGMA busy_timeout=30000` (`30 s`), caching `/metrics/error-analysis` (`30 s` TTL) & `/system/drift` (`60 s` TTL), and adding an HTTP `503 DB_BUSY` retry handler cleanly eliminates lock failures.

**Q27. How did you fix MapLibre/Deck.gl progressive memory lag across routes?**
Invoked `overlayRef.current.finalize()` plus explicit `WEBGL_lose_context` disposal inside `SpatialMap3D.jsx` cleanup paired with `<AnimatePresence mode="wait">`, freeing GPU contexts immediately between `/predict` and `/map`.

**Q28. How large is the React entry bundle after code splitting?**
Splitting heavy vendor chunks (`maplibre`, `deckgl`, `recharts`) behind `React.lazy()` pages reduced initial JS from `529.21 kB` down to **`92.68 kB`** (`27.47 kB` gzip) in the verified production build (`docs/evidence/frontend_build.txt`) `[measured by us]`.

**Q29. How does Tokyo vs NYC map centering avoid stale camera coordinates?**
`PredictionMap.jsx` and `MapCameraHUD.jsx` inspect active user predictions/coordinates dynamically, switching camera telemetry overlays (`TKY-3D` at `35.68°N` vs `NYC-3D` at `40.75°N`) on user selection without requiring reload `[measured by us]`.

**Q30. Explain your A/B cohort routing rule.**
Benchmark Foursquare accounts (`user_id >= 10`) always route through the active selected model adapter so offline and user benchmarks stay clean, whereas local low-ID test accounts (`id < 10`) exercise optional A/B traffic splitting (`services/ab_testing.py`).

**Q31. How do you verify report accuracy after every code edit?**
`scripts/verify_model_accuracy.py` checks all `24,444` test rows in `41.0 s`; `backend/.venv/bin/pytest backend/tests -q` runs `46` API/ML checks; `npx vitest run` checks `5` frontend suites; and `scripts/report_gates.py` runs automated report/UI consistency gates `[measured by us]`.

**Q32. Why did `MostFrequent Acc@1` show `0.3234` in one table and `0.3216` in another?**
`verify_model_accuracy.py` queries ties via DB venue insertion order (`0.3234`), whereas `build_analysis.py` resolves identical tie counts by index order (`0.3216`)—both within `0.3 pp` of notebook `0.3204`, documented transparently in `a04_acck_curves.json` `[measured by us]`.

**Q33. What privacy controls operate offline in `/privacy`?**
Consent boolean toggles (`Location`, `Background`, `Analytics` via `PUT /privacy/consent`), coordinate-rounded anonymized CSV export (`GET /history/{id}/export?anonymize=true`), full JSON export, and transactional cascade deletion (`DELETE /privacy/my-data`).

**Q34. What happens if someone runs the Privacy Purge button during a live presentation?**
Cascade delete permanently removes that authenticated user's check-ins, predictions, and consent records from `data/nextloc.db`; therefore live demos run purge only on disposable test accounts and keep backups via `scripts/db_backup.py`.

**Q35. How do `PSI` and `TVD` detect drift in `/dashboard`?**
`services/drift_monitor.py` compares rolling check-in local-hour histograms (`PSI`) and venue-category proportions (`TVD`) alongside out-of-vocabulary rates against precomputed train baselines in `drift_baselines`.

**Q36. Why bundle both this Vue Report and the 15-Slide Deck as single self-contained HTML files?**
Inlining JS/CSS/WebP screenshots via Vite (`vite-plugin-singlefile`) and vanilla JS ensures zero external CDN fetches, zero broken relative paths offline, and clean archival PDF generation for academic submission.

![Examiner Claim-to-Evidence Audit Decision Tree](fig:diag-viva-decision)

### Key takeaways

- Every numerical figure inside this Q&A bank maps directly to an executable file or measured evidence log inside the repository `[measured by us]`.
- Short, explicit limits (`600`-venue scope, `0.51%` brand-new `Acc@1`, `209 ms` SHAP cost) prepare presenters for adversarial faculty questioning without defensive hand-waving.

### What could go wrong

- **Citing notebook figures without verifying local drift:** Always specify whether a figure came directly from local `verify_model_accuracy.py`/`build_analysis.py` (`measured by us`) or `results_table.csv` (`reported by notebook`).

### Evidence

- Full claim provenance ledger: `docs/CLAIM_LEDGER.md`.
- Question verification index: `docs/EXAMINER_TEST.md`.
