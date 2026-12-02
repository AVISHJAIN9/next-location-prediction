# Section 3: Exploratory Data Analysis (EDA)

> **In one sentence:** Exploratory analysis over **231,796** curated check-ins shows heavily transit-skewed mobility—with **67.64%** of test targets categorized as Train Stations and **82.81%** revisiting venues already seen in training—alongside clear commute peaks and differing weekend habits between NYC (**23.15%**) and Tokyo (**29.60%**).

## 3.1 Temporal & Circadian Dynamics (Local Time)

Converting UTC timestamps with per-row `timezoneOffset` minutes exposes structured commute cycles across both cities `[measured by us]`. Morning hours (`05:00–11:59` local) exhibit concentrated weekday transit volume as commuters pass through identical stations daily, whereas afternoon (`12:00–16:59`) and evening (`17:00–20:59`) hours disperse volume toward retail, dining, and entertainment categories.

| Temporal Metric | NYC (`35,577` check-ins) | Tokyo (`196,219` check-ins) | Empirical Interpretation |
| :--- | :--- | :--- | :--- |
| Weekend Check-in Share (Sat+Sun, local time) | **23.15%** `[measured by us]` | **29.60%** `[measured by us]` | Tokyo exhibits ~`6.45 pp` higher weekend Foursquare logging density, aligning with weekend shopping/rail leisure trips. |
| Share of Curated Corpus | **15.35%** (`651` users) `[measured by us]` | **84.65%** (`2,031` users) `[measured by us]` | Global model weights and category frequencies are strongly shaped by Tokyo's commuter density. |
| Morning Test Share (`05–11` local, `N=6,476`) | High weekday hub regularity | Concentrated JR/Metro hubs | Produces highest ensemble predictability (**41.00% Acc@1 / 73.93% Acc@5** `[measured by us]`). |
| Afternoon Test Share (`12–16` local, `N=5,904`) | Mixed errands & lunches | Shopping & university activity | Produces lowest ensemble predictability (**28.64% Acc@1 / 61.37% Acc@5** `[measured by us]`). |

![Hourly Local-Time Check-in Profile (NYC vs Tokyo)](fig:chart-a02-hourly)

## 3.2 User Revisit Structure & Oracle Ceilings

Human trajectories are far from uniform random walks over 600 locations. Decomposing all **24,444** test-split transitions into prior-history buckets reveals two sharp structural ceilings `[measured by us]`:

| Transition Type in Test (`N=24,444`) | Count | Test Share | Definition | Modeling Consequence |
| :--- | :--- | :--- | :--- | :--- |
| **Visited in Train Split (`InTrain`)** | **20,242** `[measured by us]` | **82.81%** `[measured by us]` | Target venue $p_{t+1}$ appeared at least once in user's `train` split | **82.81%** is the hard theoretical ceiling for any pure personal-history memorization baseline! |
| **Immediate Same-Place Repeat** | **5,948** `[measured by us]` | **24.33%** `[measured by us]` | Target $p_{t+1}$ equals current origin venue $p_t$ | Explains strong self-transition diagonal entries in the `600×600` Markov matrix. |
| **New vs Train Split (Unseen)** | **4,202** `[measured by us]` | **17.19%** `[measured by us]` | Target $p_{t+1}$ never visited by user in `train` (includes val-only + brand-new) | Pure `user_freq` assigns exactly `0.0` score here unless blended with `Markov` transition or neural/tree priors. |

Breaking novelty down further against all prior check-ins (`train + val + preceding test`), **59.61%** (**14,572** rows) are revisits to other previously visited venues and **16.05%** (**3,924** rows) are completely brand-new venues for that user `[measured by us]`. Predicting into that `16.05%` exploration slice is fundamentally bounded unless spatial proximity (`lat`, `lon`, `dist_from_prev`) or category transitions (`Markov` transition matrix) nominate plausible neighbors.

![Test Transition Novelty & History Ceiling Breakdown](fig:chart-a03-revisit)

## 3.3 Category Skew & Hub Concentration

Among the **70 active categories** in SQLite `places` (mapped onto the `73`-element `CANONICAL_73_CATEGORIES` alphabetical lookup), check-in volume follows a steep power law:

- **Transit dominance:** `Train Station` (**67.64%** of test transitions, `16,534` rows) and `Subway` (**8.48%**, `2,074` rows) together exceed three-quarters (**76.12%**) of test prediction targets `[measured by us]`.
- **Single-hub extremes:** The busiest single hub—`Train Station (TKY) #159`—accumulates **9,761** training check-ins alone, with `16.03%` probability of transitioning right back to itself and `7.94%` transitioning to `Electronics Store (TKY) #273` (`a07_feature_importance_markov.json` `[measured by us]`).
- **Routine anchors:** Small-volume personal/daily categories exhibit extraordinary predictability: `Home (private)` (`386` test rows, **77.46% Acc@1**), `Gym / Fitness Center` (`194` rows, **70.10% Acc@1**), and `Office` (`372` rows, **64.78% Acc@1**) `[measured by us]`, whereas multi-venue retail (`Electronics Store`, `748` rows) drops to **6.82% Acc@1** because multiple adjacent stores satisfy identical contextual signatures `[measured by us]`.

![NYC vs Tokyo Curated Population & Per-User Activity Distribution](fig:chart-a01-cities)

### Key takeaways

- Local timezone normalization is essential: NYC (**23.15%**) and Tokyo (**29.60%**) show distinct weekend and circadian shapes `[measured by us]`.
- User repetition (`82.81%` in-train revisits `[measured by us]`) explains why a simple frequency table reaches high Acc@5 (`65.12%`), yet `17.19%` unseen transitions require Markov transitions and neural/tabular context `[measured by us]`.
- Transit hubs (`Train Station` + `Subway` = `76.12%` of test targets `[measured by us]`) dominate aggregate accuracy, while dense retail clusters (`Electronics Store`) remain hardest at rank `1`.

### What could go wrong

- **Mistaking self-repeats for spatial intelligence:** With `24.33%` consecutive identical check-ins in test `[measured by us]`, models can inflate `Acc@1` simply by learning high self-persistence (`place == target`). Error slicing (Section 9) isolates same-venue repeats from true inter-venue jumps so progress is transparent.
- **Tokyo class imbalance masking NYC regressions:** Because Tokyo contributes `84.18%` (`20,578 / 24,444`) of test rows, a regression harming NYC would move aggregate `Acc@1` by less than `15%` of its local drop. City-stratified evaluation is mandatory.

### Evidence

- Temporal distributions & weekend splits: `report/src/data/a02_temporal_patterns.json` (`23.15%` NYC, `29.60%` TKY) `[measured by us]`.
- Revisit & oracle analysis: `report/src/data/a03_revisit_analysis.json` (`82.81%` in-train, `24.33%` self-repeat) `[measured by us]`.
- Category & city breakdown: `report/src/data/a05_error_analysis.json` `[measured by us]`.
