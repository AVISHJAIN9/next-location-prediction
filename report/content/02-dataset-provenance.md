# Section 2: Dataset Provenance, Curation & Chronological Splits

> **In one sentence:** Starting from **801,131** raw Foursquare TSMC2014 check-ins across New York City and Tokyo, deterministic filtering retains **231,796** check-ins from **2,682** users across **600** venues partitioned strictly chronologically per user into seed, train (`181,666`), validation (`23,004`), and test (`24,444`) splits.

## 2.1 Raw Corpus Origin & Validation

The underlying empirical trace derives from the standard two-city **Foursquare TSMC2014** check-in release (`dataset_TSMC2014_NYC.txt` and `dataset_TSMC2014_TKY.txt`), stored locally as tab-separated Latin-1 text files without header rows (`8` columns: `userId`, `venueId`, `venueCategoryId`, `venueCategory`, `latitude`, `longitude`, `timezoneOffset`, `utcTimestamp`). Local integrity checks validated column structure, timestamp parsing (`%a %b %d %H:%M:%S +0000 %Y`), and row counts directly against disk files before database ingestion.

| Source File | Raw Check-ins | Local File Format | Curated Check-ins Retained | Active Users Retained | Active Venues Retained |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `dataset_TSMC2014_NYC.txt` | **227,428** `[measured by us]` | TSV, Latin-1, 8 cols | **35,577** (`15.64%` of raw) `[measured by us]` | **651** `[measured by us]` | **300** `[measured by us]` |
| `dataset_TSMC2014_TKY.txt` | **573,703** `[measured by us]` | TSV, Latin-1, 8 cols | **196,219** (`34.20%` of raw) `[measured by us]` | **2,031** `[measured by us]` | **300** `[measured by us]` |
| **Combined Corpus** | **801,131** `[measured by us]` | — | **231,796** (`28.93%` of raw) `[measured by us]` | **2,682** `[measured by us]` | **600** `[measured by us]` |

Why does Tokyo contribute **84.65%** of curated check-ins (`196,219 / 231,796`) while both cities hold identical venue counts (`300` each)? Tokyo check-ins concentrate heavily on dense commuter rail stations (`Train Station (TKY) #159` alone logs **9,761** training visits `[measured by us]`), whereas NYC check-ins spread more evenly across dispersed venues, causing more raw NYC check-ins to fall outside the top-300 city whitelist.

## 2.2 Curation Pipeline & User Identifier Disambiguation

Because original Foursquare integer user IDs collide between NYC and Tokyo (for instance, raw `userId=10` exists independently in both cities), the import script (`scripts/import_foursquare_subset.py`) prefixes city codes onto raw user identifiers—`NYC_<id>` and `TKY_<id>`—matching the **2,682** keys inside `ml_models/artifacts/v3_ensemble/place_index.json` (`user_to_idx`) verbatim. Venue identifiers (`24`-character Foursquare hex hashes) remain globally unique and filter directly against the `600`-key `place_to_idx` dictionary, while human-readable names, normalized categories, and coordinates join from `ml_models/artifacts/v3_ensemble/places_meta.csv`.

Crucially, reproducing the exact training population (`231,796` check-ins, `181,666` train / `23,004` val / `24,444` test transitions) required matching two subtle rules uncovered during reconstruction:

1. **Deduplication rule:** No consecutive identical `(user, venue)` dedupe was applied prior to splitting—immediate repeat check-ins at the same venue remain valid observations (`24.33%` of test transitions stay at the current venue `[measured by us]`).
2. **Per-user chronological slicing rule:** Sorting each user's $L_u$ check-ins by UTC timestamp generates $L_u - 1$ transition targets (steps $1 \dots L_u - 1$, where step $0$ serves as the first history anchor and receives `split='seed'`). When cutting transitions $80\% / 10\% / 10\%$ per user with floor truncation (`tr_end = int(0.8 * n_trans)`, `va_end = tr_end + int(0.1 * n_trans)`), the remainder of the `ceil`/rounding slack stays in the tail test split. Across all `2,682` users, this exact boundary rule reproduces **every count to zero error**: `2,682` seed + `181,666` train + `23,004` val + `24,444` test = `231,796` total check-ins `[measured by us]`.

![NextLoc Dataset Partitioning Funnel](fig:diag-dataset-funnel)

## 2.3 Split Census & Temporal Envelope

Every check-in row stored in SQLite `check_ins` carries its exact split label (`seed`, `train`, `val`, `test`) alongside both `timestamp` (stored UTC) and `timezoneOffset` (minutes from UTC: typically `-240`/`-300` for NYC EDT/EST and `+540` for Tokyo JST).

| Partition | Role in NextLoc Pipeline | Exact Row Count | Share of Total | Feature Store Included? |
| :--- | :--- | :--- | :--- | :--- |
| `seed` | Initial origin event per user ($t=0$, no prior source venue) | **2,682** `[measured by us]` | `1.16%` | Context anchor only |
| `train` | Model training, Markov counts, drift baselines, user/place aggregates | **181,666** `[measured by us]` | `78.37%` | **Yes (`12,665` feature_store rows)** |
| `val` | Ensemble weight selection & hyperparameter validation | **23,004** `[measured by us]` | `9.92%` | Strictly excluded (verified by test) |
| `test` | Held-out final benchmark, error slicing, calibration, case studies | **24,444** `[measured by us]` | `10.55%` | Strictly excluded (verified by test) |
| **Total Real Corpus** | All imported Foursquare subset rows | **231,796** `[measured by us]` | `100.00%` | — |

The database additionally houses **5** local demo user profiles (`user_id` 1–5, anchored around Bengaluru demonstration accounts for showcasing UI and cold-start fallback) and synthetic demo check-in rows bringing DB health totals to `2,687` users, `640` places (`600` Foursquare + `40` Bengaluru demo venues), and `233,060` total check-ins `[measured by us]`. Every analytical query, `feature_store` rebuild (`assert split='train'`), and accuracy benchmark (`verify_model_accuracy.py`) filters explicitly on the curated Foursquare subset (`231,796` check-ins) or `split='test'` (`24,444` rows).

| Corpus Metadata Attribute | Observed Value |
| :--- | :--- |
| UTC Start Timestamp | `2012-04-03` `[measured by us]` |
| UTC End Timestamp | `2013-02-16` (~10.5 months) `[measured by us]` |
| Unique Active Categories (`places`) | **70** active categories inside `73`-slot alphabetical encoder (`CANONICAL_73_CATEGORIES`) `[measured by us]` |
| Per-User History Median / IQR (Curated) | Median **52** visits (p25 **31**, p75 **93**, min **11**, max **1,426**) `[measured by us]` |

![Chronological Per-User 80/10/10 Timeline vs Rejected Random Split](fig:diag-split-timeline)

### Key takeaways

- Exact matching against the `v3_ensemble` training manifest recovered all **231,796** curated check-ins and reproduced **181,666 / 23,004 / 24,444** split sizes with zero discrepancy `[measured by us]`.
- Including both a `seed` row per user and floor-truncated per-user `80/10/10` boundaries eliminates off-by-one leakage between consecutive user trajectories.
- Prefixing user IDs (`NYC_`, `TKY_`) resolves cross-city numeric ID collisions while preserving deterministic mapping to the `2,682 × 600` user frequency table.

### What could go wrong

- **SQLite row pollution during demos:** Live demo actions (`POST /checkin`) insert new user check-ins into SQLite `check_ins`. Unless evaluations filter explicitly by `split='test'` or real Foursquare user prefixes, interactive clicks would contaminate offline metrics.
- **UTC vs Local Day Boundary:** Applying UTC timestamps directly places Tokyo afternoon check-ins (`15:00 JST`) at `06:00 UTC` (appearing as early morning) and NYC evening check-ins (`21:00 EDT`) into the next calendar UTC day; Section 5 details how local timezone conversion resolves this distortion.

### Evidence

- Import & split verification logic: `scripts/import_foursquare_subset.py` and `backend/tests/test_db_splits.py`.
- Empirical profile dump: `report/src/data/a01_dataset_profile.json` and `docs/CLAIM_LEDGER.md` `[measured by us]`.
- Database health verification: `GET /health` → `2,687` users, `640` places, `233,060` check-ins `[measured by us]`.
