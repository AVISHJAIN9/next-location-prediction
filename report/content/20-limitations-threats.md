# Section 20: Known Limitations, Honest Failures & Threats to Validity

> **In one sentence:** NextLoc predicts strictly within a fixed 600-venue NYC/Tokyo vocabulary (`36.56% Acc@1` `[measured by us]`), remains heavily driven by train-history repetition (`82.81%` oracle ceiling), struggles on never-visited venues (`0.51% Acc@1`), and trades open-world breadth for fast local CPU inference.

## 20.1 Boundary Conditions & Unsolved Gaps Stated Plainly

Honest engineering requires surfacing exactly where NextLoc cannot generalize beyond its evaluated test envelope:

1. **Closed 600-Venue Vocabulary (`28.93%` of Raw Corpus `[measured by us]`):** Both `XGBoost` (`600` classes) and `LocationGRU` (`fc: 128 → 600`) treat candidate prediction as discrete classification over `300` NYC venues and `300` Tokyo venues (`ml_models/artifacts/v3_ensemble/place_index.json`). Any venue added outside those 600 Foursquare POIs—such as Bengaluru demo locations or newly registered businesses—triggers explicit `COLD START` popularity fallback rather than personalized modeling.
2. **Marginal `Acc@1` Lift Over Simpler `XGB+GRU` Blend:** On the full `24,444`-row test split, our Final 3-Way Ensemble achieves **`0.3656` Acc@1**, whereas the 2-way `Ens(XGB+GRU)` reaches **`0.3665` Acc@1** (`-0.09 pp` difference `[measured by us]`). The justification for retaining the `[0.2, 0.2, 0.6]` weight triple lies in rank-5 (`+2.47 pp`: `66.81% → 69.28%`), rank-10 (`+3.22 pp`: `75.79% → 79.01%`), and `MRR` (`+0.0086`: `0.5032 → 0.5118`) gains rather than rank-1 superiority.
3. **Solo XGBoost Trails History Baseline at Rank 5:** Solo `XGBoost` scores **`0.6359` Acc@5**—`4.56 pp` *behind* pure `Markov+User` (`0.6815`) and even behind the simple per-user `MostFrequent` heuristic (`0.6512`) `[measured by us]`. Without ensembling `Markov+User` priors, flat 600-way softmax trees disperse probability mass too aggressively beyond rank 1.
4. **Collapse on Brand-New Venue Exploration (`0.51% Acc@1`):** On the `3,924` test check-ins (`16.05%`) where a user visits a venue unseen in prior history, Final Ensemble precision drops to **`0.51%` Acc@1** and **`5.56%` Acc@5** (`a05_error_analysis.json` `[measured by us]`), because zero `user_freq` mass starves unfamiliar places against habitual anchors.
5. **High Self-Repeat Baseline (`24.33%`) & Transit Concentration (`67.64%`):** Nearly one quarter of Foursquare test pairs repeat the exact same venue immediately, and `Train Station` (`16,534` rows) represents over two-thirds of targets `[measured by us]`. Consumer categories (`Electronics Store` `6.82% Acc@1`) perform far below headline averages.
6. **Legacy Dataset Age & Demo Persistence Caveat:** Underlying empirical check-ins span April 2012 – February 2013 (`2012-04-03` to `2013-02-16` `[measured by us]`) and reflect active Foursquare check-in adopters rather than passive GPS telemetry. Interactive UI mutations (`POST /checkin`, `/feedback`, `/privacy/consent`, `/privacy/my-data`) mutate live rows inside `data/nextloc.db` locally as demo data; restoring pristine counts uses `scripts/db_backup.py`.

## 20.2 Construct & Internal Validity Threats

- **Notebook Framework Drift:** Exact tie-breaking and float rounding between upstream notebook training runs (`results_table.csv` `[reported by notebook]`) and local Python/XGBoost/PyTorch runtimes create slight `< 0.55 pp` offsets (`XGBoost` `0.3554 → 0.3500`), tracked openly rather than normalized away `[measured by us]`.
- **Single-Writer SQLite Ceiling:** While SQLite WAL (`30 s` timeout) easily serves local concurrency, write-heavy production multi-user deployments would eventually require migrating from SQLite to PostgreSQL/PostGIS.

![NextLoc Threat Model & Closed-Set Boundary Diagram](fig:diag-threat-boundaries)

### Key takeaways

- NextLoc's core strength sits cleanly in **personalized top-5 / top-10 candidate ranking** inside covered cities (**69.28% Acc@5 / 79.01% Acc@10** `[measured by us]`), not open-world zero-shot venue discovery.
- Brand-new venue visits (`16.05%` of test) expose personalized frequency bias (`0.51% Acc@1` `[measured by us]`) directly as an open research frontier.

### Evidence

- Full stratified errors & novelty drop-offs: `report/src/data/a05_error_analysis.json` & `a03_revisit_analysis.json` `[measured by us]`.
- Benchmark discrepancies vs notebook ledger: `docs/CLAIM_LEDGER.md`.
