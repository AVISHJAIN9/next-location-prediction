# Section 9: Stratified Error Analysis & Failure Taxonomy

> **In one sentence:** Across **24,444** test transitions, NextLoc achieves **47.67% Acc@1 / 78.30% Acc@5** in NYC versus **34.47% / 67.59%** in Tokyo, and **73.86% Acc@1** on immediate repeats versus **0.51% Acc@1 / 5.56% Acc@5** on the **16.05%** brand-new exploration slice `[measured by us]`.

## 9.1 City Stratification: New York City vs. Tokyo

Aggregate benchmarks obscure significant city-level divergence because Tokyo contributes **84.18%** (**20,578**) of test evaluations while New York City accounts for **15.82%** (**3,866**) `[measured by us]`:

| City Slice | Test Rows (`N`) | Corpus Share | Ensemble Acc@1 | Ensemble Acc@5 | Why Performance Differs |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **NYC** | **3,866** `[measured by us]` | `15.82%` | **47.67%** | **78.30%** | Smaller user venue portfolios, tighter weekday corridors, and `651` users averaging `25.0` median curated visits `[measured by us]`. |
| **Tokyo (TKY)** | **20,578** `[measured by us]` | `84.18%` | **34.47%** | **67.59%** | Higher density of commuting transfers (`2,031` users averaging `62.0` median visits) yields high rank-5 recall inside overlapping transit hubs. |

![Stratified Ensemble Accuracy by City, Novelty, Activity Quartile, and Hour](fig:chart-a05-error)

## 9.2 Novelty Stratification: The Exploration Ceiling

Segmenting test transitions by whether target $p_{t+1}$ matches the current spot, revisits a past venue, or explores a venue never previously checked into by that user exposes NextLoc's primary structural boundary (`a05_error_analysis.json` `[measured by us]`):

| Transition Novelty Slice | Test Rows (`N`) | Share | Ensemble Acc@1 | Ensemble Acc@5 | Dominant Model Contributor |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Same as current place** ($p_{t+1} = p_t$) | **5,948** `[measured by us]` | `24.33%` | **73.86%** | **98.74%** | Self-transition diagonals + `XGBoost` `place` persistence |
| **Revisit (other prior place)** | **14,572** `[measured by us]` | `59.61%` | **31.05%** | **74.42%** | `user_freq` (`0.6`) + `LocationGRU` multi-step return loops |
| **Brand-new place** (unvisited by user) | **3,924** `[measured by us]` | `16.05%` | **0.51%** | **5.56%** | Only `Markov` matrix ($0.4 \times 0.6 = 0.24$ effective weight) and `XGBoost`/`GRU` vote for new destinations; personalized priors contribute zero. |

Notice the stark operational lesson: on `16.05%` of test transitions (**3,924** rows `[measured by us]`), giving `user_freq` `36%` effective weight ($0.6 \times 0.6$) heavily suppresses unseen nearby destinations, capping `Brand-new place` Acc@5 at `5.56%` even when nearby venues match semantically.

## 9.3 Activity Quartile & Time-of-Day Sensitivity

User history length and local clock phase strongly shape ranking certainty (`a05_error_analysis.json` `[measured by us]`):

| Cut Axis & Bucket | Test Rows | Share | Ensemble Acc@1 | Ensemble Acc@5 | Observed Mechanism |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Q1 (`<= 18` visits)** | **1,397** | `5.72%` | **21.47%** | **47.17%** | Sparse `user_freq` table and padded `-1` lags limit personalized certainty |
| **Q2 (`19–42` visits)** | **2,868** | `11.73%` | **29.92%** | **57.60%** | User prior stabilizes around top `2–3` hubs |
| **Q3 (`43–80` visits)** | **5,075** | `20.76%` | **37.40%** | **64.71%** | Dense routine statistics across multiple weekdays |
| **Q4 (`> 80` visits)** | **15,104** | `61.79%` | **38.94%** | **75.09%** | Largest training footprints lift top-5 candidate precision by `+27.92 pp` over Q1 `[measured by us]` |
| **Morning (`05–11` local)** | **6,476** | `26.49%` | **41.00%** | **73.93%** | Structured weekday commute into fixed transit nodes |
| **Afternoon (`12–16` local)** | **5,904** | `24.15%` | **28.64%** | **61.37%** | Lowest Acc@1 due to non-routine shopping, cafes, and ad-hoc errands |
| **Evening (`17–20` local)** | **8,720** | `35.67%` | **37.16%** | **70.26%** | Return commute funnels users back toward core stations |
| **Night (`21–04` local)** | **3,344** | `13.68%` | **40.40%** | **71.71%** | High concentration near late-night `Train Station` and `Home (private)` nodes |

## 9.4 Category Breakdown & Failure Taxonomy

| Category (Top-10 Volume Slice) | Test Rows | Share | Ensemble Acc@1 | Ensemble Acc@5 |
| :--- | :--- | :--- | :--- | :--- |
| **Train Station** | **16,534** | `67.64%` | **36.89%** | **71.91%** |
| **Subway** | **2,074** | `8.48%` | **39.44%** | **65.24%** |
| **Electronics Store** | **748** | `3.06%` | **6.82%** | **45.99%** |
| **Airport** | **454** | `1.86%` | **23.35%** | **57.49%** |
| **Home (private)** | **386** | `1.58%` | **77.46%** | **98.45%** |
| **Office** | **372** | `1.52%` | **64.78%** | **83.33%** |
| **Mall** | **293** | `1.20%` | **18.43%** | **46.42%** |
| **Bookstore** | **242** | `0.99%` | **16.12%** | **40.08%** |
| **Gym / Fitness Center** | **194** | `0.79%` | **70.10%** | **90.72%** |
| **Bridge** | **164** | `0.67%` | **54.27%** | **73.78%** |

Across failed Top-5 misses, errors cluster cleanly into four failure classes: (1) **first-visit exploration** (`3,924` unseen targets), (2) **same-category suburban competition** (`Electronics Store` `6.82% Acc@1` inside Akihabara/Shinjuku districts), (3) **short-history sparseness** (`Q1` `47.17% Acc@5`), and (4) **afternoon errand dispersion** (`28.64% Acc@1` `[measured by us]`).

## 9.5 Deep Reading of Top-5 Misses & Concrete Failure Modes

Why do top-5 misses concentrate heavily in `Electronics Store` (**6.82% Acc@1 / 45.99% Acc@5** `[measured by us]`), `Bookstore` (`16.12% Acc@1`), and `Mall` (`18.43% Acc@1`), while personal anchors such as `Home (private)` (`77.46%`), `Gym / Fitness Center` (`70.10%`), and `Office` (`64.78%`) score nearly ten times higher at rank 1? Consider two fundamental physical factors in the underlying Foursquare trace. First, dense urban commercial districts—Akihabara, Shinjuku, or Midtown retail avenues—pack multiple competing stores with identical category tags (`cat`) within `150` meters and overlapping afternoon hours (`12:00–16:59`, `28.64% Acc@1` `[measured by us]`), giving trees and GRUs no spatial wedge to pick Shop A over adjacent Shop B before a visit occurs. Second, personal routine destinations repeat hundreds of times per user across fixed weekday mornings (`41.00% Acc@1` `[measured by us]`), letting train-only `user_top_place` and `user_freq` lock confidently onto a single index. Practically, when prediction certainty falls into low-probability bins (`0–20%`) or triggers out-of-coverage fallbacks, the NextLoc web UI explicitly exposes sorted multi-candidate Top-5 cards, TreeSHAP drivers, and `COLD START` warnings rather than pretending single-pin certainty.

## 9.6 Temporal Precision & Activity Sparseness Diagnostics

Activity-quartile divergence highlights why prediction engines must surface uncertainty honestly to new accounts. Users in Quartile 1 (`<= 18` curated visits, `1,397` test transitions) hit only `21.47% Acc@1` and `47.17% Acc@5`, nearly `17.5 pp Acc@1` and `28 pp Acc@5` below heavy Quartile 4 users (`> 80` visits, `15,104` test rows hitting `75.09% Acc@5` `[measured by us]`). With few training repetitions, sparse `user_freq` rows cannot distinguish favorite evening coffee stops from occasional weekend detours, pushing weight back onto citywide `Markov` transitions (`600×600`). Meanwhile, breaking hours into four discrete `time_bucket` regimes confirms why afternoon retail (`12:00–16:59`, `28.64% Acc@1`) lags structured morning rail commutes (`05:00–11:59`, `41.00% Acc@1` `[measured by us]`): commuters ride predictable corridors to work every morning, whereas daytime shopping spreads randomly across nearby commercial blocks.

### Key takeaways

- Aggregate accuracy (**36.56% Acc@1 / 69.28% Acc@5**) masks a `+13.20 pp` NYC-over-Tokyo Acc@1 spread and wide routine vs exploration divergence `[measured by us]`.
- Personal anchors (`Home (private)` `77.46%`, `Gym / Fitness Center` `70.10%`, `Office` `64.78%`) approach near-perfect top-5 recall (`83–98%`), whereas competitive commercial districts (`Electronics Store` `6.82%`) remain ambiguous at rank 1 `[measured by us]`.
- Heavy history users (`Q4 >80` visits) outperform sparse users (`Q1 <=18`) by `+17.47 pp` Acc@1 and `+27.92 pp` Acc@5 `[measured by us]`.

### What could go wrong

- **Over-interpreting transit hub metrics as uniform consumer accuracy:** If the product pivots to restaurant or bookstore discovery outside commuter stations, effective Acc@1 drops toward `16%–19%` unless category-aware candidate filtering is added `[measured by us]`.

### Evidence

- Full stratified tables & category slice JSON: `report/src/data/a05_error_analysis.json` (`N=24,444`) `[measured by us]`.
- Per-user error dashboard endpoint backing `/dashboard`: `GET /metrics/error-analysis`.
