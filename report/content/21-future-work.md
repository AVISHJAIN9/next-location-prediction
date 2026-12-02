# Section 21: Future Work & Concrete Technical Roadmap

> **In one sentence:** Closing NextLoc's two primary gaps—**open-world spatial generalization** beyond 600 closed classes and **unseen-place discovery** above `0.51% Acc@1`—requires decoupling candidate generation from final re-ranking via H3 spatial retrieval, attention-based GRU history, and dynamic exploration weighting.

## 21.1 Near-Term Modeling Improvements

1. **Two-Stage Open-World Retrieval (`H3 + Two-Tower Ranker`):** Replace the monolithic `600`-way XGBoost/GRU classification heads with (a) an approximate spatial candidate generator pulling the top `100` open-world venues within local H3 resolution-`8`/`9` cells plus historical anchors, followed by (b) pairwise/listwise GBDT or neural scoring over dynamic query-venue features (`haversine_km`, category affinity, opening hours). This breaks the hard `600`-venue ceiling cleanly.
2. **Adaptive Exploration Gating on Novelty Signals:** Today's fixed `[0.2, 0.2, 0.6]` blend applies `0.6` `Markov+User` mass even when a user walks outside usual neighborhoods (`dist_from_prev > 15 km` or afternoon leisure hours). Training a tiny `3`-output contextual gating network $\mathbf{w}(\text{hour}, \text{dist}, \text{entropy}) \in \Delta^2$ would shift weight toward `XGBoost` and `Markov` transition edges whenever exploration cues appear, directly attacking the `5.56% Acc@5` unseen-place bottleneck `[measured by us]`.
3. **Long-Range Historical Attention Over `GRU` States:** Extending `LocationGRU` beyond `seq_len = 10` via scaled dot-product self-attention between current time/category context and multi-week periodic check-in anchors bridges weekly errands (`Gym`, `Bookstore`) missed in 10-step buffers.

## 21.2 Platform & Production Readiness Extensions

- **Platt Scaling / Temperature Calibration:** Applying single-parameter temperature scaling to ensemble probabilities on validation rows (`23,004`) can pull mid-bin under-confidence (`44.5%` predicted vs `56.6%` observed `[measured by us]`) below `0.025 ECE` with zero runtime overhead.
- **Automated Drift-Triggered Shadow Evaluation:** Wiring `GET /system/drift` `PSI`/`TVD` breach thresholds cleanly into background evaluation jobs against newly logged check-ins allows operators in `/dashboard` to schedule offline validation prior to promoting updated checkpoints.
- **PostgreSQL + PostGIS Storage Backend:** Swapping SQLite WAL connection pools (`backend/app/db/session.py`) via SQLAlchemy dialect configuration unlocks multi-worker async writes for multi-user laboratory deployments without changing React/FastAPI contracts.

![Two-Stage H3 Retrieval & Dynamic Exploration Roadmap Architecture](fig:diag-roadmap-h3)

### Key takeaways

- Breaking the 600-venue closed-set barrier demands two-stage H3 spatial candidate generation instead of wider fixed softmax matrices (`34,800+` trees).
- Contextual ensemble weight gating and validation-fit temperature calibration directly improve exploration recall and confidence alignment (`ECE = 0.0562 → < 0.025` target) at negligible serving cost.

### What could go wrong

- **Candidate retrieval recall bottlenecks:** Moving to a 2-stage H3 retriever risks pruning long-range `Airport` or commuter jumps if coarse spatial radius excludes rapid rail transitions (`speed_est <= 160 km/h` `[measured by us]`). Always union user history hubs alongside H3 local candidates.

### Evidence

- Future direction notes & baseline architectural bounds: `docs/FUTURE_WORK.md`, `report/src/data/a05_error_analysis.json`, and `report/src/data/a06_calibration.json` `[measured by us]`.
