# Section 23: Technical Glossary (Domain, ML & Systems Terms)

> **In one sentence:** This glossary defines **48 core technical terms** appearing throughout the NextLoc report, slide deck, and codebase so any term flagged in technical prose resolves cleanly on first encounter.

## 23.1 Machine Learning, Mobility & Statistics Terms

- **Acc@K (Top-K Accuracy):** Fraction of test predictions where the true next venue $p_{t+1}$ ranks within the model's top $K$ highest-probability predictions (`Acc@1` = `36.56%`, `Acc@5` = `69.28%`, `Acc@10` = `79.01%` `[measured by us]`).
- **Baseline Heuristic (MostFrequent):** Non-parametric benchmark returning each user's most-visited training venues globally (`32.16% Acc@1 / 65.12% Acc@5` `[measured by us]`).
- **Brand-New Destination:** Test transition targeting a venue absent from that user's prior visit history (`16.05%` of test rows; `0.51% Acc@1` `[measured by us]`).
- **Calibration (ECE):** Expected Calibration Error, weighting absolute gaps between predicted top-1 probability and actual accuracy across ten decile bins (`ECE = 0.0562` `[measured by us]`).
- **Canonical Categories (`CANONICAL_73_CATEGORIES`):** Sorted alphabetical 73-slot Foursquare venue category encoder (`cat` `0..72`, containing `70` active dataset categories).
- **Check-in (`check_ins` table):** Timestamped venue visit logging `user_id`, `place_id`, `lat`, `lon`, `timezone_offset`, UTC `timestamp`, and chronological `split`.
- **Closed-Set Classification:** Predicting exclusively over a fixed known label vocabulary (`600` Foursquare venues), preventing predictions outside `place_index.json`.
- **Cold Start (`is_cold_start`):** Fallback operating mode invoked when a user or coordinate origin lies outside the covered `2,682`-user / `600`-venue index (e.g., Bengaluru demo accounts).
- **Convex Blend Ensemble:** Linear weighted sum $\sum w_m \mathbf{p}_m$ with $w_m \ge 0, \sum w_m = 1$ (`[0.2, 0.2, 0.6]` over XGBoost, GRU, Markov+User).
- **DeepMove:** Academic mobility architecture pairing short-term recurrent sequence encoding with long-term periodicity attention—conceptually echoed by NextLoc's dual `GRU` + `Markov+User` branches.
- **Distance From Previous (`dist_from_prev`):** Great-circle distance in kilometers (`haversine_km`) between current venue $p_t$ and previous venue $p_{t-1}$ (`0.0` on seed check-ins).
- **Embedding Dimension (`pe`, `he`, `de`):** Dense learned lookup vector mapping discrete tokens in `LocationGRU`: place `(601×64)`, local hour `(25×16)`, weekday `(8×8)`.
- **Foursquare TSMC2014:** Public spatial check-in benchmark dataset spanning NYC (`227,428` raw rows) and Tokyo (`573,703` raw rows) over April 2012 – February 2013 `[measured by us]`.
- **Gradient Boosted Decision Trees (`XGBoost`):** Additive ensemble of regression trees trained multiclass over `58` rounds × `600` classes = `34,800` trees (`xgb_model.ubj`).
- **Haversine Distance (`haversine_km`):** Spherical trigonometry formula measuring shortest surface distance in kilometers between two `(lat, lon)` coordinate pairs.
- **H3 Spatial Index:** Hierarchical hexagonal spatial grid system useful for spatial binning and future open-world candidate generation.
- **Hour Sin / Cos (`hour_sin`, `hour_cos`):** Cyclical projection ($\sin(2\pi h/24), \cos(2\pi h/24)$) avoiding midnight wrap-around discontinuity between hour `23` and `0`.
- **In-Train Revisit (`InTrain`):** Test transitions returning to any venue observed in the user's `train` split (`82.81%` of test rows, defining the history-only oracle bound `[measured by us]`).
- **LocationGRU:** PyTorch single-layer Gated Recurrent Unit (`88 → 128` hidden size, `200,040` total parameters) consuming last `10` check-in triples.
- **Markov-1 Transition Matrix:** Empirical first-order conditional probability table (`600×600`) encoding $P(p_{t+1} \mid p_t)$ across training check-in transitions (`26.53% Acc@1` solo `[measured by us]`).
- **Markov+User:** Linear blend (`0.4 * transition + 0.6 * user_freq`) uniting corridor likelihood with personal visit habits (`68.15% Acc@5` `[measured by us]`).
- **Mean Reciprocal Rank (`MRR`):** Mean of $1/\text{rank}_i$ across evaluated examples, rewarding higher average rank placement (`0.5118` Final Ensemble `[measured by us]`).
- **Oracle Ceiling:** Theoretical maximum accuracy achievable by any model restricted exclusively to a user's historical training set (`82.81%` `[measured by us]`).
- **Padding Token (`-1` vs `600`):** Sentinel index marking missing prefix history (`-1` in XGBoost `prev_place_1..3`; `600` in `LocationGRU` place embeddings, `24` for hours, `7` for weekdays).
- **Population Stability Index (`PSI`):** Distribution drift metric quantifying bin-by-bin divergence between training hour baselines and recent incoming check-in logs.
- **Predictability Index:** Client-side information-theoretic ceiling (`1 -` normalized Shannon entropy) rendered on `/insights`.
- **Seed Check-in (`split='seed'`):** Initial earliest check-in per user (`2,682` rows total) establishing origin coordinates $p_0$ without a prior source target.
- **Sequence Length (`seq_len`):** Fixed maximum trajectory lookback depth (`10` recent check-ins) processed by `LocationGRU`.
- **Speed Estimate (`speed_est`):** Estimated travel velocity in `km/h` (`dist_from_prev / hours_since_last`), capped at `160.0 km/h` (`0.0` when `delta_sec < 1.0`).
- **Split (`seed` / `train` / `val` / `test`):** Strictly chronological per-user partitioning (`2,682` / `181,666` / `23,004` / `24,444`) preventing future target leakage into earlier training stats.
- **Target Leakage:** Accidental inclusion of future validation/test counts inside user aggregates or target labels inside inputs (shown to corrupt XGBoost Acc@1 by `-6.51 pp` `[measured by us]`).
- **Time Bucket (`time_bucket`):** Discrete 4-way local clock partition: `0` Night (`21–04`), `1` Morning (`05–11`), `2` Afternoon (`12–16`), `3` Evening (`17–20`).
- **Time Since Last (`time_since_last`):** Elapsed time in decimal **minutes** (`delta_sec / 60.0`) since the user's preceding check-in (`0.0` at seed).
- **Total Variation Distance (`TVD`):** Half L1 distance $\frac{1}{2}\sum |p_i - q_i|$ measuring categorical distribution shift between baseline and live check-ins.
- **TreeSHAP (`pred_contribs`):** Exact polynomial-time Shapley attribution computing additive log-odds push per tabular feature on XGBoost trees (`209.37 ms` p50 overhead `[measured by us]`).
- **Visits Last 24h (`visits_last_24h`):** Rolling 24-hour intensity counter **including** the current check-in (`minimum = 1`).

## 23.2 Systems, Privacy & Engineering Terms

- **A/B Parity Cohort (`id < 10` vs `id >= 10`):** Deterministic routing rule ensuring benchmark Foursquare users (`id >= 10`) evaluate against the active adapter without random silent model splits.
- **API Wiretap (`⌘J`):** Collapsible frontend developer drawer inspecting live HTTP endpoints, status codes, `X-Request-ID`, and `X-Process-Time-Ms`.
- **Cold Model Load:** One-time memory initialization loading `xgb_model.ubj`, `gru_model.pt`, and `markov_user_tables.npz` on startup (`417.29 ms` `[measured by us]`).
- **Context Features (`context_features`):** Strict 30-key backend dictionary returned on `FeatureBuilderResult` supplying route metadata and Prediction Studio feature drawer fields.
- **DB_BUSY (HTTP 503):** Controlled FastAPI overload error response triggered if SQLite lock acquisition exceeds `30,000 ms`.
- **Deck.gl + MapLibre GL:** GPU-accelerated WebGL map stack rendering 3D coordinate extruded trajectories, arc predictions, and spatial camera telemetry (`NYC-3D`, `TKY-3D`).
- **DPDP Consent Model:** Local privacy governance workflow offering explicit tracking toggles, coordinate-masked CSV export, and right-to-be-forgotten erasure.
- **Feature Store (`feature_store` table):** Pre-aggregated SQLite table (`12,665` rows `[measured by us]`) storing train-only user and venue statistics verified by runtime SQL assertions.
- **JWT HS256 Token:** Signed JSON Web Token (`7-day` TTL) authenticating user routes and scoping WebSocket connections.
- **Rate Limiting (`slowapi`):** Sliding-window request throttle bounding general routes at `600 req/min` and auth endpoints (`/auth/login`, `/auth/register`) at `20 req/min`.
- **WAL Mode (`journal_mode=WAL`):** SQLite Write-Ahead Logging concurrency setting allowing non-blocking parallel HTTP reads during single-writer check-in transactions.
- **WEBGL_lose_context:** Browser WebGL extension invoked on `SpatialMap3D` unmount to immediately reclaim GPU buffers across rapid React route transitions.

![Domain, Modeling & Systems Concept Dependency Map](fig:diag-glossary-map)

### Key takeaways

- Precise vocabulary definitions prevent subtle ambiguities such as confusing `time_since_last` (minutes vs hours), `-1` vs `600` padding, or `22` XGBoost columns vs `30` API `context_features`.
- Both offline ML metrics and live localhost engineering components carry verified definitions anchored in code and saved logs.

### What could go wrong

- **Assuming metric parity across mismatched cutoffs:** Comparing `Acc@1` on `Same-place` (`73.86%`) against `Brand-new` (`0.51%`) without inspecting novelty slices misleads product stakeholders badly.

### Evidence

- Canonical code definitions: `ml_models/features_v3.py`, `ml_models/ensemble_adapter.py`, `backend/app/db/session.py`, `backend/app/api/routes/privacy.py`.
- Verified numbers index: `docs/CLAIM_LEDGER.md` `[measured by us]`.
