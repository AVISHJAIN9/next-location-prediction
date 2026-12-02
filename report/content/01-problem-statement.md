# Section 1: Problem Statement & Scope

> **In one sentence:** Next-location prediction forecasts the single venue a tracked user will check into next given their current coordinates, local time, venue category, and sequential check-in prefix over a fixed 600-place candidate catalog.

## 1.1 Formal Problem Definition

Human urban mobility exhibits both strong spatial periodicity—regular home, transit, and workplace loops—and context-dependent branching shaped by weekday versus weekend rhythms and time of day. Formally, let $\mathcal{V} = \{v_0, v_1, \dots, v_{599}\}$ denote the closed discrete set of $600$ target venues, and let a user $u \in \mathcal{U}$ ($|\mathcal{U}| = 2{,}682$) have a chronological check-in trace up to step $t$:

$$S_u^{(t)} = \big((p_1, \tau_1), (p_2, \tau_2), \dots, (p_t, \tau_t)\big), \quad p_i \in \mathcal{V}$$

where each check-in carries latitude, longitude, venue category $c_i \in \{0, \dots, 72\}$, UTC timestamp $\tau_i^{\text{utc}}$, and local timezone offset $\Delta_{\text{tz}}$. Given history $S_u^{(t)}$ and current check-in context at step $t$, **NextLoc** outputs a normalized probability vector $\hat{\mathbf{y}}^{(t)} \in \Delta^{599}$ ranking all $600$ candidate venues $v \in \mathcal{V}$ from highest to lowest likelihood for step $t+1$.

Evaluating $\hat{\mathbf{y}}^{(t)}$ focuses on top-$K$ ranking metrics rather than binary accuracy alone, because real location-aware assistants typically present either one auto-suggested destination (`Acc@1`), a short card carousel (`Acc@5`), or a scrollable shortlist (`Acc@10`), alongside inverse-rank positioning (`MRR`).

## 1.2 Why Closed-Set Ranking & Hybrid Modeling

| Design Axis | Choice in NextLoc | Alternative Rejected | Engineering Tradeoff |
| :--- | :--- | :--- | :--- |
| Candidate space | Closed 600-venue multi-class classification | Open-world 100k+ venue ANN search | Enables calibrated softmax & exact `34,800`-tree XGBoost multiclass scoring in `< 20 ms`, at the cost of zero recall outside the 600 POIs. |
| Model family | Weighted blend `[0.2, 0.2, 0.6]` of `XGBoost`, `LocationGRU`, `Markov+User` | Single-family deep sequence model | Preserves `XGBoost` top-1 discrimination (`35.00%` `[measured by us]`) while capturing strong personal habit recall from `Markov+User` (`68.15% Acc@5` `[measured by us]`). |
| Execution topology | Localhost SQLite WAL + pre-warmed FastAPI worker | Cloud microservices / external vector DB | Guarantees deterministic zero-cost offline execution for demonstrations (`417.29 ms` cold load `[measured by us]`). |
| Out-of-coverage users | Explicit `is_cold_start` popularity fallback | Uncalibrated argmax over NYC/TKY priors | Surfaces an honest `COLD START` UI state rather than predicting Manhattan subways for Bengaluru users. |

Unlike generic recommender problems where items remain independent of geometry, next-venue prediction sits tightly constrained by physical reachability (`dist_from_prev`, `speed_est`), urban transit hubs (`Train Station` accounts for **67.64%** of test targets `[measured by us]`), and user-specific habits (**82.81%** of test check-ins revisit a venue the user visited in training `[measured by us]`). Consequently, tabular feature engineering (`user_top_place`, coordinates), temporal gating (`LocationGRU` over steps `t-9..t`), and empirical transition tables (`Markov+User`) capture orthogonal failure modes.

## 1.3 System Goals & Verification Standard

To avoid common notebook-versus-production drift, NextLoc enforces three concrete contracts:

1. **Same-path offline evaluation:** All accuracy numbers reported for production use the identical `build_features` and `EnsembleLocationPredictor` code paths called by `POST /predict`, rather than notebook-only DataFrame shortcuts.
2. **Temporal leakage prevention:** Global venue popularity, per-user statistics (`user_total_visits`, `user_unique_places`, `user_top_place`, `user_top_place_share`), drift baselines, and cold-start city rankings are computed strictly from `split='train'` rows (`N = 181,666` plus `2,682` initial seed rows `[measured by us]`), never peeking into validation or test records.
3. **Interactive inspection & user agency:** Every prediction exposes its 22 model features (`30` context keys in the API payload), latency breakdown, on-demand TreeSHAP waterfall attributions, and user feedback / privacy purge controls persisted locally in SQLite.

![Why Discrete Venue Ranking Beats Averaged Coordinate Regression](fig:diag-ranking-vs-regression)

### Key takeaways

- NextLoc frames next-location forecasting as 600-way contextual ranking conditioned on local-time geometry, recent trajectory prefixes, and train-only user statistics.
- Three distinct model biases—gradient-boosted trees, gated recurrent sequences, and first-order/user-frequency priors—address short-head classification versus personalized candidate recall.
- Strict train-only aggregation and explicit cold-start boundaries keep evaluation metrics grounded and inspectable end to end.

### What could go wrong

- **Geographic relocation of an existing user:** If an NYC commuter flies to Tokyo cleanly, `Markov+User` user priors (`0.6` weight) still pull toward Manhattan unless coordinates and recent prefix overrides are weighted dynamically.
- **Sparse initial sequences:** Users with only `1` prior check-in pad two of three `prev_place_*` features with `-1` (and 9 of 10 GRU steps with token `600`), compressing sequential signal until additional visits accrue.

### Evidence

- Candidate vocabulary & user index counts: `ml_models/artifacts/v3_ensemble/place_index.json` (`600` places, `2,682` users) `[measured by us]`.
- Route handler & inference flow: `backend/app/api/routes/predictions.py`, `backend/app/services/feature_builder.py`, `ml_models/ensemble_adapter.py`.
- Full test metrics & revisit oracle ceiling: `report/src/data/a03_revisit_analysis.json` (`82.81%` in-train revisit rate `[measured by us]`).
