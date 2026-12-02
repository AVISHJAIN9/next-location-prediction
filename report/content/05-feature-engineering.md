# Section 5: Feature Engineering & Forensic Parity Verification

> **In one sentence:** Live prediction reconstructs all **22** tabular features inside `ml_models/features_v3.py` (within a **30-key** context payload checked at inference) using strict train-only `feature_store` statistics, local timezone offsets, 73 canonical alphabetical categories, and `-1`/`600` sequence padding verified directly against `xgb_model.ubj` splits.

## 5.1 Resolving Training-Serving Skew by Evidence

When early backend prototypes computed `hour`, `dow`, `cat`, `time_bucket`, or `prev_place_*` from UTC timestamps or ad-hoc lookups, live `XGBoost` predictions diverged sharply from saved benchmarks. Rather than guessing training definitions, systematic inspection of `xgb_model.ubj` split thresholds (via `scripts/feature_probe.py`) established every exact encoding rule (`FEATURE_NAMES`, 22 ordered columns):

| Forensic Question | Evidence Found in `xgb_model.ubj` Trees | Fixed Definition in `ml_models/features_v3.py` |
| :--- | :--- | :--- |
| **`cat` encoding** (`70` categories) | Tree thresholds span `0.5` through `71.5` (`73` slots sorted alphabetically, including `Airport`..`Zoo`) | Alphabetical `CANONICAL_73_CATEGORIES` zero-indexed lookup (`Cat -> idx`) `[measured by us]` |
| **`time_bucket` cutoffs** | Integer splits exclusively at `0.5`, `1.5`, `2.5` (4 discrete buckets `0..3`) | `{0: Night (21–04), 1: Morning (05–11), 2: Afternoon (12–16), 3: Evening (17–20)}` via `compute_time_bucket(local_hour)` |
| **`prev_place_1/2/3` padding** | Splits near `-0.5` isolate missing prefix history from real `0..599` venue indices | `-1` for XGBoost missing history slots (`prev_place_1/2/3`); `600` (`N_PLACES`) for `LocationGRU` padding tokens `[measured by us]` |
| **UTC vs Local Time** | Commute and weekend splits align with NYC (`-240/-300m`) and Tokyo (`+540m`) offsets | Convert UTC + `timezone_offset` minutes *before* extracting `hour`, `dow`, `month`, `time_bucket`, `is_weekend` |
| **`time_since_last` & `dist_from_prev`** | Elapsed thresholds span `0.01667` (`1 s` in minutes) to `88,294.0 min`; distances `0.0..26.2 km`; speeds `0.0..152.9 km/h` | `minutes` (`delta_sec / 60.0`), `km`, and `km/h` capped at `160.0 km/h` (`0.0` when `delta_sec < 1.0` or seed row) |
| **`visits_last_24h`** | Tree splits span `2..24` with zero splits at `1`, confirming values are always `>= 1` | Rolling 24-hour count **including** the current check-in (`min = 1`) `[measured by us]` |
| **`user_*` leakage vs train-only** | Computing `user_*` with validation/test leakage drops Acc@1 from `0.3533` to `0.2903` (`Δ = -6.51 pp`) | Aggregated strictly from `split='train'` rows; unseen users hit cold-start popularity `[measured by us]` |
| **Current place vs Target leakage** | `place`, `lat`, `lon` refer strictly to current origin check-in $p_t$, predicting $p_{t+1}$ | Zero target fields included (leaking target yields invalid `0.3802 Acc@1`) `[measured by us]` |

## 5.2 Exact 22-Feature Model Vector (`FEATURE_NAMES`) & Units

`EnsembleLocationPredictor.predict_single` validates and feeds the exact ordered 22-column array (`ml_models/features_v3.py`) below into `xgb.DMatrix`:

| # | Feature Name | Group | Exact Formula / Domain | Unit / Range |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `place` | Origin Venue | `place_to_idx[current_place_id]` (current check-in origin $p_t$) | `0..599` (int) |
| 2 | `lat` | Spatial Geometry | Origin venue latitude | degrees `[-90, 90]` |
| 3 | `lon` | Spatial Geometry | Origin venue longitude | degrees `[-180, 180]` |
| 4 | `cat` | Origin Venue | Alphabetical `LabelEncoder` over `CANONICAL_73_CATEGORIES` | `0..72` (int) |
| 5 | `hour` | Local Time | Local hour `(utc + tz_offset).hour` | `0..23` (int) |
| 6 | `hour_sin` | Cyclic Time | $\sin(2\pi \cdot \text{hour} / 24)$ | `[-1.0, 1.0]` |
| 7 | `hour_cos` | Cyclic Time | $\cos(2\pi \cdot \text{hour} / 24)$ | `[-1.0, 1.0]` |
| 8 | `dow` | Local Time | Local weekday `Mon=0 .. Sun=6` | `0..6` (int) |
| 9 | `is_weekend` | Local Time | `1` if `dow >= 5` else `0` | `{0, 1}` |
| 10 | `month` | Local Time | Local calendar month | `1..12` (int) |
| 11 | `time_bucket` | Local Time | `0: Night (21–04)`, `1: Morning (05–11)`, `2: Afternoon (12–16)`, `3: Evening (17–20)` | `{0, 1, 2, 3}` |
| 12 | `prev_place_1` | Trajectory Lag | Venue index at $t-1$ (`-1` if absent) | `-1` or `0..599` |
| 13 | `prev_place_2` | Trajectory Lag | Venue index at $t-2$ (`-1` if absent) | `-1` or `0..599` |
| 14 | `prev_place_3` | Trajectory Lag | Venue index at $t-3$ (`-1` if absent) | `-1` or `0..599` |
| 15 | `time_since_last` | Kinematics | Elapsed time since $p_{t-1}$ (`delta_sec / 60.0`; `0.0` at seed) | minutes `>= 0` |
| 16 | `dist_from_prev` | Kinematics | `haversine_km(p_{t-1}, p_t)` (`0.0` at seed step) | km `>= 0` |
| 17 | `speed_est` | Kinematics | `min(dist_km / (delta_sec / 3600.0), 160.0)` (`0.0` if `delta_sec < 1.0`) | km/h `[0, 160]` |
| 18 | `visits_last_24h` | Rolling Intensity | Rolling 24-hour count **including** current check-in $p_t$ | count `>= 1` |
| 19 | `user_total_visits` | Train User Stats | Count of user check-ins in `split='train'` | count |
| 20 | `user_unique_places` | Train User Stats | Distinct venue count in user's `split='train'` rows | count |
| 21 | `user_top_place` | Train User Stats | Most-visited train venue index for user | `0..599` (or `-1`) |
| 22 | `user_top_place_share` | Train User Stats | `top_place_count / user_total_visits` | `[0.0, 1.0]` |

While `XGBoost` consumes these **22** numeric columns in exact order, `backend/app/services/feature_builder.py` packages a wider **30-key** `context_features` dictionary inside `FeatureBuilderResult` containing human-readable venue metadata, rolling activity context, and local clock readouts for the API response and UI `37 Features` / Feature Inspector drawer, keeping `recent_history` and `current_timestamp` as separate structured fields on `FeatureBuilderResult` so `len(context_features) == 30` remains strictly enforced by `backend/tests/test_features.py` `[measured by us]`.

![Feature Extraction & Parity Alignment Pipeline](fig:diag-feature-pipeline)

## 5.3 Train-Only Feature Store & Zero Leakage Guard

All user summary aggregates (`user_total_visits`, `user_unique_places`, `user_top_place`, `user_top_place_share`) and venue popularity rankings populate SQLite `feature_store` (**12,665** rows `[measured by us]`) inside `backend/scripts/rebuild_feature_store.py` (or `POST /admin/retrain-trigger`), enforced by a runtime `assert` requiring `split == 'train'` in SQL filters. Automated regression tests insert a synthetic `split='val'` check-in and confirm place popularity counters remain byte-identical `[measured by us]`.

![XGBoost Top-15 Feature Split Gain Rankings](fig:chart-a07-gain)

## 5.4 Group-by-Group Feature Intuition & Contrasting GRU Sequence Inputs

Every column inside `FEATURE_NAMES` serves an explicit physical or behavioral role verified via real tree splits (`scripts/feature_probe.py`). The spatial group (`place`, `cat`, `lat`, `lon`) anchors geographic locality so Tokyo stations never compete with Manhattan coffee shops. The cyclic and local-clock group (`hour`, `hour_sin`, `hour_cos`, `dow`, `is_weekend`, `month`, `time_bucket`) resolves midnight wrap-around discontinuities while separating structured weekday commutes (`time_bucket = 1` Morning) from weekend shopping errands. Kinematics (`prev_place_1..3`, `time_since_last` in decimal minutes, Haversine `dist_from_prev` in kilometers, bounded `speed_est`, and inclusive `visits_last_24h`) distinguish fast inter-borough rail transfers from slow neighborhood strolls or repeat stationary check-ins (`time_since_last < 10 min`). Finally, aggregate train-only statistics (`user_total_visits`, `user_unique_places`, `user_top_place`, `user_top_place_share`) encode stable individual habit concentration without reading a single validation or test target. By contrast, `LocationGRU` ignores these scalar summaries completely and consumes only padded sequences of length `10` over discrete `(place, hour, dow)` integer indices, forcing recurrent hidden weights to learn sequential trajectory motifs directly `[measured by us]`.

## 5.5 Why Padding Token Values Differ Between `XGBoost` and `LocationGRU`

A subtle invariant uncovered during forensic validation is that two models running inside the same ensemble cannot share identical sentinel tokens for missing check-in lags. For `XGBoost`, numeric split trees inspect ordered integers along `[0..599]` when prior visits exist and split cleanly around `-0.5` when missing lag columns (`prev_place_1`, `prev_place_2`, `prev_place_3`) carry `-1`. By contrast, `LocationGRU` indexes discrete `torch.nn.Embedding` lookup tables (`pe` shape `601 × 64`, `he` shape `25 × 16`, `de` shape `8 × 8`), which reject negative integer indices in PyTorch (`IndexError` out-of-range). Consequently, `LocationGRU` maps missing history slots exclusively to the dedicated tail pad row (`600` for places, `24` for hours, `7` for weekdays) inside `ml_models/ensemble_adapter.py` `[measured by us]`.

### Key takeaways

- Forensic inspection of `xgb_model.ubj` split nodes eliminated silent UTC, category-alphabetical ordering, and padding bugs across all **24,444** test rows `[measured by us]`.
- `XGBoost` consumes **22** tabular features; `LocationGRU` consumes up to **10** historical steps (`place`, `hour`, `dow` padded with `600`, `24`, `7`); `FeatureBuilderResult.context_features` exposes **30** API-contract keys inspected in the UI drawer `[measured by us]`.
- `feature_store` contains **12,665** entries derived exclusively from `split='train'` rows, protected by runtime assertion and pytest verification `[measured by us]`.

### What could go wrong

- **Dict key injection breaking API contracts:** Attaching extra sequence arrays directly onto `context_features` violates the strict 30-key schema check (`test_features.py`); sequence fields (`recent_history`, `current_timestamp`) must remain separate properties on `FeatureBuilderResult` and only be shallow-copied inside the route call.
- **Timezone omission for manual web check-ins:** Browser check-ins without an explicit city `timezone_offset` default cleanly via city lookup (NYC `-300`/`-240`, Tokyo `+540`) rather than shifting user local hours into overnight gaps.

### Evidence

- Forensic feature builder & canonical categories: `ml_models/features_v3.py`, `backend/app/services/feature_builder.py`, `scripts/feature_probe.py`.
- Leakage guard test & feature schema tests: `backend/tests/test_features.py` and `backend/tests/test_feature_store_leakage.py` (part of `46 passed` in `docs/evidence/pytest_full.txt`) `[measured by us]`.
- Feature gain rankings (`user_top_place` `21.043`, `lon` `14.389`, `lat` `13.679`): `report/src/data/a07_feature_importance_markov.json` `[measured by us]`.
