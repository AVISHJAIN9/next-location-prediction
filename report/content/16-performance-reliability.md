# Section 16: Performance Profiling, Latency & Reliability Engineering

> **In one sentence:** Warm v3.0 inference executes in **16.60 ms** median (`17.17 ms` p95) without TreeSHAP and **225.96 ms** (`253.06 ms` p95) with TreeSHAP `[measured by us]`, while stack optimizations eliminated `1,093.0 ms` weather blocking, WebGL GPU context leaks, and unthrottled polling.

## 16.1 Inference Latency Decomposition (`a09_latency_breakdown.json`)

Profiling 100 warm single-sample `POST /predict` passes after startup initialization (`417.29 ms` cold load, `990.3 MB` peak RSS `[measured by us]`) isolates exactly where CPU milliseconds spend budget:

| Pipeline Stage | p50 (ms) | p95 (ms) | Mean (ms) | Share of Non-SHAP Time |
| :--- | :---: | :---: | :---: | :---: |
| Feature Vector + GRU Sequence Build | `1.61` | `1.75` | `1.64` | `9.7%` |
| **XGBoost 34,800-Tree Forward Pass** | **`14.47`** | **`14.92`** | **`14.60`** | **`87.2%`** |
| LocationGRU PyTorch Forward (`seq_len=10`) | `0.49` | `0.56` | `0.50` | `3.0%` |
| Markov+User NumPy Lookup (`600×600`) | `0.01` | `0.02` | `0.01` | `< 0.1%` |
| Convex Blend & Top-K ArgSort | `0.01` | `0.01` | `0.01` | `< 0.1%` |
| **Total Inference (SHAP Disabled)** | **`16.60`** | **`17.17`** | **`16.76`** | **`100.0%` (`[measured by us]`)** |
| **TreeSHAP `pred_contribs=True` (On-Demand)** | **`209.37`** | **`233.85`** | **`212.69`** | — |
| **Total Inference (SHAP Enabled)** | **`225.96`** | **`253.06`** | **`229.45`** | **Within `< 300 ms` UX ceiling `[measured by us]`** |

![Component Inference Latency Comparison (With vs Without TreeSHAP)](fig:chart-a09-latency)

TreeSHAP traversal over `34,800` decision trees consumes **`12.6×`** the execution time of the forward pass itself (`209.37 ms` vs `16.60 ms` p50 `[measured by us]`). Disabling TreeSHAP by default in `/predict/batch` and offline evaluation scripts keeps `24,444`-row test evaluation at `~41 s` total wall time `[measured by us]`.

## 16.2 Eleven Performance & Stability Bugs Diagnosed and Fixed

Systematic measurement (`docs/PERFORMANCE_DIAGNOSIS.md`) surfaced and resolved eleven concrete bottlenecks across the full localhost stack before final packaging:

| Bug / Bottleneck | Measured Before | Root Cause | Fix & Measured After |
| :--- | :--- | :--- | :--- |
| **1. Monolithic initial JS bundle** | `529.21 kB` index (`~3,336 kB` eager load) | Unsplit `maplibre-gl` (`1,075.97 kB`), `deck.gl` (`979.35 kB`), and `recharts` (`531.35 kB`) | `React.lazy()` + Vite chunks cut entry JS by `82.7%` to `91.71 kB` (`92.68 kB` current build `[measured by us]`) |
| **2. Progressive WebGL canvas lag** | Climbing VRAM across page switches | Missing `overlayRef.current.finalize()` and `WEBGL_lose_context` cleanup | Explicit Deck/MapLibre teardown cleanly releases GPU buffers |
| **3. 60 FPS React re-render storm** | Stuttering trajectory map UI | `requestAnimationFrame` mutating component state `60×/sec` in `HistoryMapPage` | Throttled state frames to `~22 fps` (`64%` fewer reconciliations) |
| **4. Premature HTTP `429` lockouts** | `11 × 429` errors in 130 requests | `120 req/min` rate ceiling hit by 5s polling + live socket pings | Tuned ceiling to `600 req/min` + calm UI retry banner (`0` `429` errors in 20-cycle test) |
| **5. `/predict` blocking external network call** | **`1,093.0 ms`** max latency | Synchronous `httpx.Client` call on request thread during weather lookup | Non-blocking offline cache fallback (`6.0 ms` p50 / `9.2 ms` max on light adapter) |
| **6. Full DOM tree crash on runtime errors** | Blank screen on GPU/chart exception | Missing React `ErrorBoundary` wrappers | Route- and chart-scoped `ErrorBoundary` cards with inline `Retry` recovery |
| **7. Orphaned in-flight fetches after unmount** | Race warnings after fast navigation | Missing `AbortController` propagation in `api.js` | Page unmount aborts stale HTTP requests immediately |
| **8. Redundant repeated `GET` traffic** | Full `/history` refetch on every mount | Zero client TTL caching | `30 s` stale-time cache in `api.js` resolves repeat switches `< 5 ms` |
| **9. Uncached `/metrics/error-analysis` & `/system/drift` scans** | **`193.1 ms`** & `29.4 ms` max latency | Re-scanning all DB rows on every 5-second dashboard poll | `30 s`/`60 s` server TTL cache drops endpoints to `2.2 ms` (`84×` speedup) and `2.1 ms` |
| **10. Duplicate WebSockets + unthrottled live predicts** | Multiple open sockets triggering continuous `POST /predict` | Component-level WS initialization in child components | Singleton `WebSocketContext` (`1` socket/user) + `3.5 s` inference throttle |
| **11. Slow repeat bcrypt logins** | **`401.2 ms`** p50 / `408.6 ms` max | High password-hashing cost on synchronous demo account switches | Verified password hash `TTLCache` cuts repeat logins to **`3.7 ms`** p50 (`108×` faster) |

## 16.3 Navigation Loop & Concurrency Reliability (`20x` Stress Verification)

Replaying 20 consecutive navigation cycles (`Map → Predict → Dashboard → Map`) paired with WebSocket pings validated `20/20` completion (`100%`), `0` HTTP `429`/`5xx` failures, `24.0 ms` average cycle duration (`66.9 ms` p95), and zero dangling WebSocket connections (`PERFORMANCE_DIAGNOSIS.md`). Concurrent checks on `/predict` and read endpoints confirm SQLite WAL + `30 s` busy timeout handle simultaneous UI and verification traffic cleanly without lock errors.

## 16.4 Why Local Optimization Outperformed Hardware Scaling

Diagnosing slow startup navigation and tail spikes (`docs/PERFORMANCE_DIAGNOSIS.md`) revealed that poor user responsiveness came from accidental blocking I/O and React reconciliation loops rather than raw CPU limits of XGBoost or PyTorch GRU. Removing synchronous external weather HTTP lookups (`httpx.Client` blocking up to `1,093.0 ms`), caching repeat bcrypt password verifications (`401.2 ms` down to `3.7 ms`), pre-warming `v3_ensemble` models into memory on startup (`417.29 ms` cold boot), splitting Vite bundles down by `82.5%` to `92.68 kB`, and terminating GPU WebGL contexts cleanly across routes reduced perceived interaction time by more than an order of magnitude on standard laptop CPUs `[measured by us]`. Because warm ensemble scoring clears five pipeline hops in `16.60 ms` p50 (`17.17 ms` p95) with `209.37 ms` TreeSHAP reserved explicitly for single-instance user explanation requests, NextLoc requires zero external accelerators or server clusters during live demonstrations.

## 16.5 Memory Footprint, Concurrent Load & Bottlenecks Still Visible

Measuring full-stack memory residency and remaining hot paths keeps optimization reporting honest (`a09_latency_breakdown.json` and `docs/PERFORMANCE_DIAGNOSIS.md`). Loading all three v3.0 inference models (`xgb_model.ubj` `75.58 MB` binary parsed into tree nodes, `LocationGRU` PyTorch tensors, and NumPy transition tables) brings analysis worker peak memory to **`990.3 MB` RSS** `[measured by us]`. On laptops with tight RAM headroom, launching duplicate background workers multiplies that `~990 MB` footprint linearly—reinforcing why `start_dev.sh` runs a single pre-warmed Uvicorn instance backed by WAL connection pooling. Meanwhile, two operations remain intentionally bounded rather than instantaneous: cold model pre-warming consumes **`417.29 ms`** on boot (`0 ms` impact on live user clicks once warmed), and on-demand TreeSHAP waterfall attribution traverses all `34,800` trees at **`209.37 ms` p50** (`233.85 ms` p95) `[measured by us]`. Profiling confirms that deferring SHAP strictly to explicit inspection preserves fast baseline UI responsiveness.

### Key takeaways

- Core v3.0 three-way prediction completes in **`16.60 ms`** p50 (`17.17 ms` p95), leaving > `280 ms` headroom inside the interactive `300 ms` budget when SHAP is deferred to explicit user inspection `[measured by us]`.
- Lazy route bundles, explicit WebGL cleanup, server TTL caches, and singleton WebSocket management turned a laggy prototype into a responsive multi-page tool `[measured by us]`.
- Eliminating synchronous external HTTP weather lookups on `/predict` removed `1+ second` tail stalls completely on localhost.

### What could go wrong

- **Excessive SHAP bursts on large batch exports:** Enabling TreeSHAP inside loop scripts over `24,444` test instances at `209.37 ms` per sample would consume ~`85 minutes` sequentially; explainability must remain single-instance on demand.
- **Unreclaimed WebGL contexts if third-party components remount rapidly:** Rapidly toggling `Predict` and `Map` inside `<AnimatePresence>` requires `mode="wait"` so old GPU canvases tear down before new ones initialize.

### Evidence

- Microbenchmark component timings (`a09_latency_breakdown.json`): `scripts/build_analysis.py` `[measured by us]`.
- Root-cause matrix, bundle sizes (`529.21 kB → 91.71 kB` initial optimization), and 20-cycle logs: `docs/PERFORMANCE_DIAGNOSIS.md`.
- Current Vite build artifact summary (`92.68 kB` index): `docs/evidence/frontend_build.txt` `[measured by us]`.
