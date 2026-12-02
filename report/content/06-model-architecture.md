# Section 6: Model Architecture (Three-Way Hybrid Ensemble)

> **In one sentence:** NextLoc scores all 600 candidate venues through three orthogonal predictors—a **34,800-tree XGBoost** classifier (**0.2** weight), a **200,040-parameter LocationGRU** recurrent network (**0.2** weight), and a **600×600 Markov + User Frequency** table (**0.6** weight)—fused via linear convex combination.

## 6.1 Architectural Overview & Mathematical Formulation

Let $\mathbf{x}_t \in \mathbb{R}^{22}$ denote the structured feature vector at check-in step $t$, $\mathbf{H}_t = \big((p_{t-k}, h_{t-k}, d_{t-k})\big)_{k=0}^{9}$ denote the last-10 sequence window (padded when shorter), and $u \in \{0, \dots, 2681\}$ denote the integer user index. NextLoc computes three independent probability distributions over the 600 target venues:

$$\mathbf{p}_{\text{ens}} = 0.20\,\mathbf{p}_{\text{xgb}}(\mathbf{x}_t) + 0.20\,\mathbf{p}_{\text{gru}}(\mathbf{H}_t) + 0.60\,\mathbf{p}_{\text{mu}}(p_t, u)$$

where the personalized Markov branch blends global first-order transition likelihood with smoothed user visit frequencies:

$$\mathbf{p}_{\text{mu}}(p_t, u) = 0.40\,\mathbf{P}_{\text{trans}}[p_t, :] + 0.60\,\mathbf{P}_{\text{user}}[u, :]$$

![Three-Way Ensemble Fusion Architecture](fig:diag-ensemble-arch)

Notice the symmetry and discipline across components: all three branches emit exact calibrated probability simplexes summing to $1.0$ across indices `0..599` before weighted summation, ensuring no single unnormalized logit scale overrides the fusion weights.

## 6.2 Branch 1: Tabular Gradient Boosted Trees (`XGBoost`)

| Artifact Property | Measured Value | Source |
| :--- | :--- | :--- |
| Serialized Artifact | `ml_models/artifacts/v3_ensemble/xgb_model.ubj` (**75,578,199** bytes / `72.1 MiB`) | `a12_model_facts.json` `[measured by us]` |
| Boosting Structure | **58** boosting rounds × **600** classes = **34,800** decision trees | Booster JSON dump `[measured by us]` |
| Input Feature Dimensionality | **22** exact ordered columns (`FEATURE_NAMES`) | `ml_models/features_v3.py` `[measured by us]` |
| Inference Latency (CPU single call) | **14.47 ms** p50 / **14.92 ms** p95 (without SHAP) | `a09_latency_breakdown.json` `[measured by us]` |
| Solo Test Performance (`N=24,444`) | **35.00% Acc@1** · **63.59% Acc@5** · **72.77% Acc@10** · **0.4820 MRR** | `scripts/build_analysis.py` `[measured by us]` |

Tree gain rankings highlight why `XGBoost` dominates solo `Acc@1`: its top split features directly isolate user-specific regularity (`user_top_place` gain **21.043**, `user_total_visits` **10.369**, `user_top_place_share` **8.840**) jointly with continuous spatial coordinates (`lon` **14.389**, `lat` **13.679**) and local time (`cat` **6.217**, `time_bucket` **3.207**) `[measured by us]`.

## 6.3 Branch 2: Sequential Recurrent Encoder (`LocationGRU`)

`LocationGRU` processes up to `seq_len = 10` chronologically ordered recent visits into a single `128`-dimensional sequence state and projects onto all `600` destination logits via PyTorch (`cpu` eval mode):

| Layer / Tensor | Dimensions | Parameters | Role & Padding Token |
| :--- | :--- | :--- | :--- |
| `pe.weight` (Place Embedding) | `(601, 64)` | **38,464** | Embeds `0..599` venue indices; `600` reserved as zero/padding token |
| `he.weight` (Hour Embedding) | `(25, 16)` | **400** | Embeds local hour `0..23`; `24` reserved as padding token |
| `de.weight` (Weekday Embedding) | `(8, 8)` | **64** | Embeds weekday `0..6`; `7` reserved as padding token |
| `gru` (`GRU(88 → 128)`) | `weight_ih (384,88)`, `hh (384,128)`, biases | **83,712** | Concatenated `(64+16+8)=88`-dim step sequence into `128`-dim hidden state |
| `fc` (`Linear(128 → 600)`) | `weight (600,128)`, `bias (600,)` | **77,400** | Multi-class log-softmax projection over all `600` target places |
| **Total Model Parameters** | — | **200,040** `[measured by us]` | Lightweight `0.49 ms` p50 forward latency `[measured by us]` |

Because `LocationGRU` reads up to `10` steps (`t-9 .. t`) rather than only `3` lag IDs (`prev_place_1..3` in XGBoost), it achieves **64.28% Acc@5** and **73.46% Acc@10** solo—outperforming solo `XGBoost` at `K >= 5` despite consuming zero continuous distance or `user_top_place` summary scalars `[measured by us]`.

## 6.4 Branch 3: Transition Matrix & User Prior (`Markov+User`)

The third component stores precomputed empirical statistics inside `markov_user_tables.npz`:

- **`transition` `(600, 600)`**: Row-normalized conditional probability $P(p_{t+1} \mid p_t)$ computed from consecutive training transitions. For example, at `Train Station (TKY) #159`, top outgoing transitions reach `Train Station (TKY) #159` (`0.1603`), `Electronics Store (TKY) #273` (`0.0794`), and three nearby `Train Station` hubs `[measured by us]`.
- **`user_freq` `(2682, 600)`**: Smoothed empirical distribution over the 600 venues observed in each user's training check-ins. When a known training user has seen a candidate corridor before, `0.40 * transition[current] + 0.60 * user_freq[user]` achieves **68.15% Acc@5** and **77.83% Acc@10** in just **0.01 ms** median lookup time `[measured by us]`.
- **`global_pop` `(600,)`**: Corpus-wide fallback density invoked when `current_place_idx` or `user_idx` lies outside index coverage (or combined with city-specific `train_visits` fallback in the backend service).

![LocationGRU Tensor Dimensions & Embedding Architecture](fig:diag-gru-architecture)

## 6.5 Worked Intuition: How Probability Simplexes Vote Without Weight Explosion

Before mixing three heterogeneous models—decision trees splitting piecewise rectangular regions, recurrent neural networks applying hyperbolic-tangent gating, and normalized count matrices—their output vectors must live on a shared numerical scale. Each branch outputs a non-negative 600-element vector summing to $1.0$: $\mathbf{p}_{\text{xgb}}$ via leaf-sum multi-class softmax over `34,800` trees, $\mathbf{p}_{\text{gru}}$ via `torch.softmax(logits, dim=-1)` on `Linear(128 -> 600)`, and $\mathbf{p}_{\text{mu}}$ as a convex combination of row-normalized transition rows and Laplace-smoothed personal visit counts. Because linear convex combinations of calibrated distributions retain strict non-negativity and sum-to-one closure automatically, no second-stage logistic calibration head is required before ranking top-$K$ destinations. Giving `Markov+User` weight `0.60` acts as a high-precision Bayesian prior tuned to habitual venues (`82.81%` in-train revisit rate `[measured by us]`), while `XGBoost` (`0.20`) and `LocationGRU` (`0.20`) break ties sharply whenever local time or rapid sequential movement favors a non-dominant commute branch.

### Key takeaways

- Combining `XGBoost` (**34,800** trees), `LocationGRU` (**200,040** weights), and `Markov+User` balances sharp top-1 context discrimination against reliable top-10 candidate coverage `[measured by us]`.
- PyTorch `GRU` forward pass (`0.49 ms`) and NumPy `Markov+User` lookup (`0.01 ms`) add negligible cost compared to `XGBoost` (`14.47 ms`), keeping three-way inference under `17 ms` median without SHAP `[measured by us]`.
- Strict token alignment (`600` GRU pad, `-1` XGB pad, local `hour/dow`) prevents silent out-of-range embedding lookups.

### What could go wrong

- **Wrong sign on `markov_user_blend_weight`:** Reversing the inner formula from `0.4 * transition + 0.6 * user_freq` to `0.6 * transition + 0.4 * user_freq` degrades `Markov+User` performance and shifts the final ensemble away from delivered benchmarks (`ensemble_adapter.py` fixed line 278 cleanly `[measured by us]`).
- **Missing or corrupted `.npz` / `.pt` / `.ubj` artifacts at startup:** Model loading (`417.29 ms` cold init `[measured by us]`) validates all files inside `ml_models/artifacts/v3_ensemble/`; if absent, `EnsembleLocationPredictor` raises during startup pre-warm so operators never serve silent zeros.

### Evidence

- Model architecture constants & parameter audit: `ml_models/ensemble_adapter.py` and `report/src/data/a12_model_facts.json` `[measured by us]`.
- Transition table examples & gain weights: `report/src/data/a07_feature_importance_markov.json` `[measured by us]`.
- Inference timing breakdown: `report/src/data/a09_latency_breakdown.json` `[measured by us]`.
