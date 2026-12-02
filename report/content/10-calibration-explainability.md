# Section 10: Probability Calibration, SHAP Attribution & Worked Traces

> **In one sentence:** Across **24,444** test predictions, NextLoc's 3-way ensemble yields a modest Expected Calibration Error (**ECE = 0.0562**) with mild under-confidence in middle probability bins (**31.00%** mean confidence vs **36.56%** empirical accuracy) `[measured by us]`, paired with on-demand TreeSHAP waterfall explanations (`209.37 ms` p50 `[measured by us]`).

## 10.1 Reliability Curve & Calibration Metrics (`N=24,444`)

Well-calibrated probabilities allow UI consumers to trust displayed confidence badges (`0%–100%`) rather than treating softmax values purely as ordinal scores. Evaluating 10 uniform top-1 confidence deciles over the full test split gives **ECE = 0.0562**, with mean predicted top-1 probability `0.3100` trailing empirical top-1 accuracy `0.3656` by `-5.56 pp` `[measured by us]`:

| Confidence Bin | Test Count | Mean Predicted Confidence | Empirical Top-1 Accuracy | Gap (`Accuracy - Confidence`) |
| :--- | :--- | :--- | :--- | :--- |
| `0–10%` | **941** | `8.56%` | `7.97%` | `-0.59 pp` `[measured by us]` |
| `10–20%` | **7,123** | `15.30%` | `16.78%` | `+1.48 pp` `[measured by us]` |
| `20–30%` | **6,382** | `24.73%` | `29.13%` | `+4.40 pp` `[measured by us]` |
| `30–40%` | **4,092** | `34.49%` | `44.16%` | `+9.67 pp` `[measured by us]` |
| `40–50%` | **2,528** | `44.51%` | `56.57%` | `+12.05 pp` `[measured by us]` |
| `50–60%` | **1,262** | `54.31%` | `65.37%` | `+11.06 pp` `[measured by us]` |
| `60–70%` | **834** | `64.71%` | `74.94%` | `+10.23 pp` `[measured by us]` |
| `70–80%` | **559** | `74.38%` | `83.90%` | `+9.52 pp` `[measured by us]` |
| `80–90%` | **366** | `84.42%` | `85.25%` | `+0.83 pp` `[measured by us]` |
| `90–100%` | **357** | `95.58%` | `95.24%` | `-0.34 pp` `[measured by us]` |

Why is the ensemble systematically **under-confident** in the `30%–80%` confidence range (`+9.5 pp` to `+12.1 pp` accuracy surplus `[measured by us]`)? Because convex linear averaging ($0.2\,\mathbf{p}_{\text{xgb}} + 0.2\,\mathbf{p}_{\text{gru}} + 0.6\,\mathbf{p}_{\text{mu}}$) pulls down peak confidence whenever `XGBoost`, `LocationGRU`, and smoothed `Markov+User` agree on the same rank-1 destination with moderately high—but slightly dispersed—mass across each branch's top candidate! Crucially, in the extreme tails (`0–10%` and `80–100%`), calibration stays tight within `< 0.9 pp` `[measured by us]`.

![Ten-Bin Top-1 Reliability Diagram & ECE Analysis](fig:chart-a06-calibration)

## 10.2 TreeSHAP Attribution & Global Split Gains

When a user triggers `Explain Why` / `Run Inference` with `include_shap=true` inside `/predict`, XGBoost computes exact TreeSHAP additive feature contributions (`pred_contribs=True`) for the predicted top venue index over the `22` input columns:

| Top Global Feature | XGBoost Gain Weight | Typical Interpretability Meaning in SHAP Waterfall |
| :--- | :--- | :--- |
| `user_top_place` | **21.043** `[measured by us]` | Anchors long-term habit pull toward or away from user's home commuter hub |
| `lon` / `lat` | **14.389** / **13.679** `[measured by us]` | Localizes city corridor (`NYC` vs `TKY`) and neighborhood cluster |
| `user_total_visits` / `user_unique_places` | **10.369** / **8.668** `[measured by us]` | Adjusts concentration prior vs exploratory breadth |
| `user_top_place_share` | **8.840** `[measured by us]` | Scales dominance of top recurring destination |
| `place` / `cat` | **6.670** / **6.217** `[measured by us]` | Encodes current origin anchor (`Train Station` vs `Subway`) |
| `time_bucket` / `hour_sin` | **3.207** / **2.836** `[measured by us]` | Captures commute morning vs retail afternoon contextual shifts |

Computing `pred_contribs=True` across all `34,800` trees adds **209.37 ms** p50 (`233.85 ms` p95), expanding total `/predict` time from **16.60 ms** (no SHAP) to **225.96 ms** p50 / **253.06 ms** p95 `[measured by us]`—still inside the interactive `300 ms` UX budget while strictly isolated to on-demand single requests rather than `/predict/batch`.

## 10.3 Worked End-to-End Trace (`NYC_1000` & `TKY` Test Examples)

Inspecting a real test trajectory (`NYC_1000` from `a11_worked_examples.json` `[measured by us]`) shows how all three branches collaborate cleanly:

1. **Sequence Context (`steps 6–10`):** User `NYC_1000` alternates shuttle trips between `Train Station (NYC) #76` (`12:14 UTC`) and `Train Station (NYC) #23` (`12:34 UTC`, lag `prev_place_1 = 76`, `prev_place_2 = 23`).
2. **Branch Outputs:** `Markov+User` assigns high conditional weight to the paired station return (`Train Station (NYC) #23`), while `LocationGRU` recognizes the `A → B → A` oscillatory rhythm and `XGBoost` aligns `time_bucket`, `dist_from_prev`, and `user_top_place`.
3. **Final Ensemble Output:** NextLoc ranks **`Train Station (NYC) #23` at Rank #1 with `46.1%` probability** (`Train Station (NYC) #76` #2 at `39.5%`, `Stadium (NYC) #4` #3 at `2.0%`), matching the held-out ground truth `[measured by us]`. Users can step interactively through both real NYC and Tokyo traces inside this report's offline Step-by-Step Predictor Widget (Section 15 & Sidebar interactive widget).

![Worked Step-by-Step Feature & Probability Contributions (NYC_1000)](fig:diag-shap-waterfall)

## 10.4 Explainability Boundaries & Sign Convention Under TreeSHAP

Understanding what TreeSHAP actually measures prevents misinterpreting explanation bars inside Prediction Studio (`/predict`). Calling XGBoost `pred_contribs=True` computes exact Shapley additive contributions in **log-odds space** for the predicted destination index over the `22` input columns plus the bias intercept (`base_score`), guaranteeing exact additive completeness: summing all 22 feature contributions plus the expected base value reproduces XGBoost's raw margin before softmax normalization. Positive green bars indicate that a feature value (such as `user_top_place = 23` matching the candidate hub or afternoon `time_bucket = 2`) increases XGBoost's predicted likelihood relative to training expectation; negative rose bars signal suppressive shifts. However, two strict caveats apply: first, TreeSHAP decomposes *only* XGBoost's `0.20` weight inside the 3-way ensemble—it cannot attribute why `LocationGRU` activated over ten sequence steps or why `Markov+User` assigned transition weight (`0.60`). Second, Shapley values measure statistical contribution within observed check-in correlations rather than causal transport intervention.

### Key takeaways

- Aggregate calibration across **24,444** test instances achieves **ECE = 0.0562**, accurately distinguishing near-certain repeats (`95.24%` accuracy at `90–100%` confidence) from ambiguous errands (`7.97%` at `0–10%`) `[measured by us]`.
- TreeSHAP stays fast enough for interactive single-user inspection (`209.37 ms` median overhead) while keeping standard non-SHAP predictions at `16.60 ms` p50 `[measured by us]`.
- Real case traces (`NYC_1000` commuting alternation) demonstrate interpretable agreement across spatial coordinates, user priors, and sequence lags.

### What could go wrong

- **Displaying raw probabilities as absolute risk without noting convex compression:** Users seeing `44.5%` confidence should understand real accuracy averages `56.6%` (`+12.05 pp` conservative slack `[measured by us]`) because blending three distinct probability vectors flattens sharp spikes.
- **Misreading TreeSHAP as global causal importance:** TreeSHAP reflects purely XGBoost's `0.2` share of the ensemble decision on tabular inputs—it cannot explain `LocationGRU`'s recurrent hidden activations or `Markov+User`'s transition table weights separately.

### Evidence

- Reliability bins & ECE calculation: `report/src/data/a06_calibration.json` `[measured by us]`.
- Gain & Markov tables: `report/src/data/a07_feature_importance_markov.json` `[measured by us]`.
- Worked traces & 10 real case studies: `report/src/data/a11_worked_examples.json` and `report/src/data/a10_case_studies.json` `[measured by us]`.
- Latency cost comparison (with vs without SHAP): `report/src/data/a09_latency_breakdown.json` `[measured by us]`.
