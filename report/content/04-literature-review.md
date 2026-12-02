# Section 4: Literature & Architectural Context

> **In one sentence:** NextLoc synthesizes four established mobility paradigms—first-order Markov transitions, recurrent sequence encoders inspired by DeepMove, gradient-boosted tabular trees (XGBoost) with TreeSHAP explanations, and discrete spatial indexing concepts such as H3—choosing a fast three-way late fusion suited to CPU localhost serving.

## 4.1 Four Paradigms in Next-Place Forecasting

Research on Foursquare-scale human mobility (`TSMC2014`) converges around four modeling traditions, each answering a different failure mode observed in check-in logs:

| Paradigm | Representative Approach | Core Signal Captured | Blind Spot When Used Alone | Role in NextLoc v3.0 |
| :--- | :--- | :--- | :--- | :--- |
| **Transition & Personal Frequency Priors** | Personalized Markov + User Frequency | Direct $A \to B$ corridor links (`transition_matrix`) and personal venue counts (`user_freq`) | Assigns zero or global-popular fallback to non-visited coordinates; ignores continuous hour/speed context | **Markov+User branch** (`0.6` ensemble weight; `0.4` transition + `0.6` user blend) |
| **Recurrent Sequence Models** | GRU / DeepMove-style trajectory networks | Multi-step sequential ordering and temporal embeddings (`seq_len=10`) across places, hours, and weekdays | Slower to pick up stationary tabular attributes like aggregate user share or exact continuous coordinates without extra fusion layers | **LocationGRU branch** (`0.2` ensemble weight; `200,040` params) |
| **Gradient-Boosted Decision Trees** | XGBoost Multiclass (`600` objectives) | Non-linear thresholds on engineered gaps (`time_since_last`, `dist_from_prev`, `speed_est`), cyclic time (`sin/cos`), and aggregate user stats | Cannot dynamically attend over arbitrary-length unordered variable trajectories without hand-crafted lag features (`prev_place_1..3`) | **XGBoost branch** (`0.2` ensemble weight; `34,800` trees) |
| **Discrete Spatial Indexing & Calibration** | Hierarchical hexagonal grids (H3 concepts), reliability calibration, TreeSHAP | Density-normalized neighborhood aggregation, probability faithfulness (`ECE`), per-prediction feature attribution | Pure spatial discretization loses POI-level semantic boundaries (`Coffee Shop` vs `Subway` inside one cell) | **Spatial HUD telemetry + TreeSHAP waterfall (`POST /predict`)** |

## 4.2 DeepMove Context vs. NextLoc Design Choices

Attentional recurrent models in the **DeepMove** family highlight that human check-ins exhibit multi-scale periodicity: short-term transitions reflect immediate physical movement along a trip, while historical attention weights long-term recurrent routines (such as weekday commutes or weekend errands). DeepMove models both inside a single end-to-end neural network combining embeddings, bidirectional or multi-layer recurrent blocks, and historical attention.

NextLoc achieves an analogous decomposition without heavy joint neural backpropagation at serving time by factorizing the two time scales across explicit branches:

1. **Short-term trajectory branch (`LocationGRU`):** Reads the last `10` check-ins encoded with learned `64`-dim venue embeddings, `16`-dim local hour embeddings, and `8`-dim weekday embeddings, summarizing sequential momentum inside a `128`-unit hidden state.
2. **Long-term personal periodicity (`Markov+User` + `XGBoost` user aggregates):** Rather than scanning an unbounded multi-month historical sequence via attention layers on every HTTP request, pre-computed train-only `user_freq` distributions and `feature_store` summary columns (`user_top_place`, `user_top_place_share`, `user_unique_places`, `user_total_visits`) encode personal stability in $O(1)$ lookup time (`1.61 ms` feature build p50 `[measured by us]`).

## 4.3 Why Late Probability Fusion Rather Than Feature Stacking

An alternative design feeds `LocationGRU` hidden states or softmax logits directly as input columns into `XGBoost` (two-stage stacking). NextLoc intentionally uses **late convex linear blending** ($\mathbf{p}_{\text{ens}} = 0.2\,\mathbf{p}_{\text{xgb}} + 0.2\,\mathbf{p}_{\text{gru}} + 0.6\,\mathbf{p}_{\text{markov\_user}}$) for three practical reasons grounded in our test evidence:

- **No cross-validation stacking leakage:** Stacking requires generating out-of-fold (`train` CV) predictions across `600` classes—multiplying `58 × 600 = 34,800` tree training cost by $K$ folds (`5×`)—while late convex blending requires evaluating only simple 3-parameter weight triples over held-out validation rows (`23,004` rows, Table 8.2 `[measured by us]`).
- **Graceful interpretability:** Operators and evaluators in `/dashboard` and `/predict` can inspect independent model baselines (`XGBoost`, `GRU`, `Markov+User`), switch individual versions cleanly via `POST /admin/model-version` (`v1.0` Baseline, `v2.0` Markov, `v3.0` Ensemble), and obtain clean TreeSHAP explanations strictly on the `22` human-readable tabular features (`lat`, `lon`, `user_top_place`, `hour`, `dist_from_prev`) rather than opaque latent GRU dimensions.
- **Complementary calibration:** Combining peaked tabular splits (`XGBoost` Acc@1 = `35.00%`) with smoother frequency priors (`Markov+User` Acc@5 = `68.15%`) yields a well-behaved probability calibration (`ECE = 0.0562` `[measured by us]`).

## 4.4 Intuition Before Mechanism: Choosing Among Mobility Families

Consider why urban location forecasting differs fundamentally from static product ranking. A consumer buying a book rarely checks into the exact same ISBN twice within one week; a metro commuter checks into `Train Station (NYC) #23` ten times in five workdays `[measured by us]`. First-order **Markov chains** model spatial adjacency cleanly by tabulating conditional jumps $P(p_{t+1} \mid p_t)$ inside a $600 \times 600$ sparse matrix, yet Markov transitions forget *who* is traveling and *when* they prefer morning express hubs versus evening errands. Adding user-specific visit priors (`Markov+User`) stabilizes personal identity rapidly, while **XGBoost** contributes flexible nonlinear partitioning across real-valued spatial coordinates (`lat`, `lon`), rolling 24-hour burst counts, and velocity constraints (`speed_est <= 160 km/h`). Finally, **Gated Recurrent Units (`LocationGRU`)** compress multi-step ordering over up to ten recent stops without exploding manual lag columns, echoing DeepMove's dual-timescale intuition in under half a millisecond per forward pass `[measured by us]`.

![Architectural Tradeoffs Across Four Mobility Modeling Paradigms](fig:diag-paradigm-comparison)

### Key takeaways

- NextLoc divides short-term sequential momentum (`LocationGRU`), non-linear context thresholds (`XGBoost`), and empirical personal routines (`Markov+User`) across modular components rather than a single monolithic deep attention network.
- Foursquare `TSMC2014` provides clean multi-city contrast (`NYC` vs `TKY`), testing whether embeddings and transition priors generalize across dramatically different urban hub densities.
- Late probability ensembling retains fast CPU latency (`16.60 ms` p50 `[measured by us]`), clean model-duel explainability, and direct TreeSHAP attribution over named domain features.

### What could go wrong

- **Equal-horizon assumption in GRU vs Markov:** Because `Markov+User` holds fixed `0.6` weight regardless of sequence length, brand-new users with sparse `user_freq` receive uninformative zeros from the personal prior side until `Markov` transitions (`0.4` inner blend) or `XGBoost` (`0.2`) compensate.
- **Unmodeled multi-hop spatial neighborhoods:** Without explicit H3 hexagonal neighbor pooling at target time, spatially adjacent venues of the same category (`Electronics Store (TKY)`) must earn probability individually through historical counts or tree splits.

### Evidence

- Model inventory & parameter counts: `report/src/data/a12_model_facts.json` `[measured by us]`.
- Ensemble adapter & blending math: `ml_models/ensemble_adapter.py` and `ml_models/README.md`.
- Solo vs ensemble comparisons: `report/src/data/a04_acck_curves.json` `[measured by us]`.
