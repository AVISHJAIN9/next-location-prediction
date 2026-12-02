# Section 15: The NextLoc Website, Page by Page (P1–P9 Full Workbench Guide)

> **In one sentence:** NextLoc exposes seven React 18 routes (`/login`, `/register`, `/predict`, `/map`, `/insights`, `/dashboard` with four operational tabs, and `/privacy`) plus persistent navigation chrome (`AppLayout`, `DemoUserSwitcher`, `⌘K` Command Palette, `Demo Tour`, and `⌘J` API Wiretap), documented below across all **P1–P9** dimensions alongside **14** annotated Playwright screenshots.

## 15.1 Site-Wide Architecture & Cross-Page Systems

### 15.1.1 Layout Shell, Navigation Chrome & Route Catalog (`AppLayout.jsx`)

Every authenticated view inside NextLoc mounts inside `frontend/src/components/layout/AppLayout.jsx`, synchronizing header navigation pills, a collapsible desktop side rail, an active-user city telemetry indicator (`NEW YORK (NYC) 40.7128°N 74.0060°W` vs `TOKYO (TKY) 35.6762°N 139.6503°E`), a `15-second` `/health` heartbeat dot (`healthy` / `degraded` / `offline`), a `DemoUserSwitcher` menu, theme toggle (`Sun` / `Moon`), global keyboard triggers (`⌘K`, `⌘J`), and a `< 768 px` mobile slide-out drawer.

| Route Path | Component File | Auth Guard | Lazy Chunk? | Primary Purpose |
| :--- | :--- | :--- | :---: | :--- |
| `/login` | `LoginPage.jsx` | Public (unauthenticated landing) | Yes | Email/password sign-in + 1-click Demo Persona cards |
| `/register` | `RegisterPage.jsx` | Public | Yes | Provision new local account inside `data/nextloc.db` |
| `/predict` | `PredictionPage.jsx` | JWT Protected (`ProtectedRoute`) | Yes | 3D prediction studio, Duel mode, Teleport, What-If, TreeSHAP, Feedback |
| `/map` | `HistoryMapPage.jsx` | JWT Protected | Yes | 3D trajectory replay, venue search, Nearby Radar, Check-in modal, WebSocket Live |
| `/insights` | `InsightsPage.jsx` | JWT Protected | Yes | Mobility DNA telemetry: Predictability Index, 7×24 Heatmap, Transition Ribbons |
| `/dashboard` | `DashboardPage.jsx` | JWT Protected | Yes | 4 tabs: Benchmarks & A/B, Live Telemetry (<300ms SLA), Ops & Batch, Drift & Errors |
| `/privacy` | `PrivacyConsentPage.jsx` | JWT Protected | Yes | DPDP opt-in consent switches, sanitized CSV, JSON export, cascade purge |

![End-to-End Authenticated User Journey Across NextLoc Routes](fig:diag-user-journey)

### 15.1.2 Authentication, Token Lifecycle, Lockout & User Isolation

NextLoc implements strict local HS256 JWT authentication via `AuthContext.jsx` and `backend/app/core/security.py`:

- **Token Issuance & Storage:** Submitting `/login` or clicking a demo card (`POST /auth/demo-switch/{id}`) validates credentials (`TTLCache`-accelerated PBKDF2/bcrypt verification cutting repeat switch latency from `401.2 ms` to `3.7 ms` `[measured by us]`) and receives an HS256 JWT bearer token (`7-day` TTL) stored in `localStorage`.
- **Automatic Session Validation & 401 Eviction:** `AppLayout` and `ProtectedRoute` validate `GET /auth/me` cleanly; any stale or revoked bearer token returning HTTP `401` clears `localStorage` and redirects automatically back to `/login`.
- **Rate-Limit Backoff:** Brute-force bursts on `/auth/login` or `/auth/register` trigger sliding-window limits at `20 req/min` per client; global API calls tolerate `600 req/min`, returning clean structured backoff errors handled by inline toast banners (`frontend/src/services/api.js`).
- **User Data Isolation:** Routes reading/mutating histories (`/history/{user_id}`), exports, consents (`/privacy/consent`), or purges (`/privacy/my-data`) enforce server-side ownership checks against the authenticated JWT principal. Note an important design parity decision: `DemoUserSwitcher` explicitly calls authenticated `/auth/demo-switch/{id}` rather than forging unauthenticated user query parameters.

### 15.1.3 Consent & Privacy Propagation (`AuthContext` ↔ `/privacy`)

Privacy flags (`location_tracking`, `background_collection`, `analytics_sharing`) load at login inside `AuthContext` (`GET /privacy/consent`) and govern active client collection panels. Disabling `Location Tracking` hides automatic coordinate streaming across `/map`'s Live Radar tab immediately while retaining historical inspection inside `/map` and `/insights`. Purging via `DELETE /privacy/my-data` invalidates local storage and returns cleanly to `/login`.

### 15.1.4 Theme Engine, Design Tokens & Typography (`ThemeContext.jsx`)

`ThemeContext` synchronizes `document.documentElement.classList.toggle('dark')` across Tailwind CSS variables, MapLibre dark (`obsidian` charcoal slate) vs light (`stone` ivory canvas) vector styles, and Recharts grid contrasts. Headline typography pairs crisp geometric sans labels with fixed-width monospace telemetry (`font-mono`) so numeric probabilities (`0.4614`), timestamps, coordinates, and `X-Process-Time-Ms` badges stay visually aligned.

### 15.1.5 3D WebGL Spatial Engine, Caching, Error Boundaries & Global Overlays

Across `/predict` and `/map`, `SpatialMap3D.jsx` renders MapLibre GL canvases layered with Deck.gl (`ScatterplotLayer`, `ArcLayer`, `ColumnLayer`, `TripsLayer`, `TextLayer`). Four engineering safeguards (`PERFORMANCE_DIAGNOSIS.md`) protect multi-hour demos:

1. **GPU Resource Cleanup:** Component teardown explicitly invokes `overlayRef.current.finalize()` and `gl.getExtension('WEBGL_lose_context')?.loseContext()`, wrapped inside `<AnimatePresence mode="wait">` so two WebGL canvases never fight for limited GPU slots simultaneously.
2. **Dynamic Camera Sync (`MapCameraHUD`):** Both `/predict` (`PredictionMap.jsx`) and `/map` compute coordinate bounding anchors per logged-in user—moving smoothly from Midtown Manhattan (`NYC-3D`, `40.75°N`) to Tokyo (`TKY-3D`, `35.68°N`) or Bengaluru (`GEO-3D`) without stale state carry-over.
3. **Client Caching, Abort & Debounce:** `api.js` caches static/idempotent GET calls (`30 s` TTL), attaches `AbortController` cleanup signals on unmount, and debounces search/slider triggers (`180–300 ms`).
4. **Scoped Error Boundaries & Global Overlays:** Every chart and map sits inside `<ErrorBoundary>` with a local `Retry` recovery button. Meanwhile, pressing **`⌘K` (`Ctrl+K`)** opens `CommandPalette.jsx` (fast jump across routes, theme flip, live `GET /places/search` query, demo switcher, and the 5-step guided **Presentation Tour**), and **`⌘J` (`Ctrl+J`)** opens `ApiWiretapDrawer.jsx` (live HTTP method, URL, status code, `X-Request-ID`, `X-Process-Time-Ms`, payload preview, and one-click `cURL` copy).

### 15.1.6 Command Palette (`⌘K`), Presentation Tour & API Wiretap (`⌘J`) Mechanics

Beyond primary page routes, three global overlays embedded inside `AppLayout.jsx` support rapid exploration during faculty evaluations and developer debugging without leaving the active map viewport:

- **`CommandPalette.jsx` (`⌘K` / `Ctrl+K`):** Opens a centered searchable modal indexing four live capability groups: launching the interactive 5-step **Presentation Tour**, jumping directly across all authenticated SPA pages (`/map`, `/insights`, `/predict`, `/dashboard`, `/privacy`), flipping light/dark UI themes cleanly, switching active demo personas via `POST /auth/demo-switch/{id}`, and issuing `180 ms` debounced live searches against `GET /places/search?q=<query>&limit=6` once two or more characters are typed. Pressing `ArrowUp`/`ArrowDown` tracks highlight state while `Enter` navigates directly or runs search centering smoothly within the React Router lifecycle.
- **`PresentationTour.jsx` (Guided Walkthrough):** Provides an automated or step-by-step `5-stop` showcase script (`Map → DNA → Privacy Vault → Prediction Studio → SLA Telemetry`) with play/pause countdown automation (`14 seconds` per stage) and clean persona transitions via `switchDemoUser`, designed strictly to walk viewers through real active FastAPI endpoints rather than canned slides.
- **`ApiWiretapDrawer.jsx` (`⌘J` / `Ctrl+J`):** Subscribes directly to `wiretapBus` inside `frontend/src/services/wiretap.js`, capturing every outgoing HTTP request made by the SPA (`method`, `path`, HTTP `status`, `cacheHit` status, response byte payload, server-injected `X-Request-ID`, and `X-Process-Time-Ms`). Users filter calls live by method or path, pause streaming updates while reading JSON payloads, inspect `p95` duration summaries across captured requests, and copy reproducible `cURL` commands directly to the clipboard with one click (`navigator.clipboard.writeText`).

### 15.1.7 Complete Frontend-to-Backend API Mapping Audit

Every interactive button, dropdown, scrubber, and background heartbeat across NextLoc resolves cleanly to documented endpoints verified in `docs/openapi.json` (`81 KB`) with zero hidden mock endpoints:

| Calling Page / Module | UI Trigger | HTTP Method & Path | Response Cache / Throttle | Verified Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `AppLayout.jsx` | Mount & `15 s` heartbeat | `GET /health` | Uncached lightweight probe | Renders green/amber/red backend status dot + ping ms |
| `LoginPage.jsx` & `Switcher` | Persona cards & Login form | `GET /auth/demo-users`, `POST /auth/login`, `demo-switch/{id}` | Auth limiter `20/min`; HMAC hash TTL | Authenticates user and stores 7d HS256 JWT bearer |
| `RegisterPage.jsx` | Create Account submit | `POST /auth/register` | Auth limiter `20/min` | Provisions fresh user + default `user_consents` row |
| `PredictionPage.jsx` | Inference, Duel, What-If, Teleport | `POST /predict` (`include_shap`, `model_version`) | `300 ms` slider debounce + `AbortController` | Computes ensemble Top-K, TreeSHAP waterfall, `context_features` |
| `PredictionPage.jsx` | Model Duel Mode ON | Parallel `POST /predict` (`v1.0` & `v2.0`) | Concurrent `Promise.allSettled` | Side-by-side comparison on identical origin coordinates |
| `PredictionPage.jsx` | Accuracy feedback buttons | `POST /feedback` | Invalidates error-analysis cache | Records `is_accurate` correction tied to `prediction_id` |
| `HistoryMapPage.jsx` | Initial mount, Filter, Search, Check-in | `GET /history/{id}`, `GET /places/search`, `POST /checkin` | `30 s` GET cache; `180 ms` search debounce | Loads trajectory geometry, jumps to POIs, saves visits |
| `HistoryMapPage.jsx` | Spatial Nearby Radar click | `GET /places/nearby?lat=...&lon=...&limit=25` | Uncached spatial Haversine scan | Surfaces intersecting venues at clicked coordinates |
| `HistoryMapPage.jsx` | Live Radar tab stream | `WS /ws/location/{user_id}` + `>= 3.5 s` throttle | Singleton socket per user ID | Streams real-time position pings & throttled predictions |
| `InsightsPage.jsx` | Mount & Re-compute DNA | `GET /history/{user_id}?limit=1000` | `30 s` client cache | Feeds client Shannon entropy & `7×24` rhythm builder |
| `DashboardPage.jsx` | Mount, Poll Now, Export | `GET /metrics`, `/system/telemetry`, `/metrics/error-analysis`, `/system/drift` | Server `30–60 s` TTL + client state cache | Populates KPIs, SLA series, 7-row bar chart, PSI/TVD |
| `DashboardPage.jsx` | Ops Hot-Swap, Rebuild, Batch | `POST /admin/model-version`, `retrain-trigger`, `/predict/batch` | Mutates active adapter / train `feature_store` | Live adapter switching & batch non-SHAP inference |
| `PrivacyConsentPage.jsx` | Consent, CSV/JSON Export, Purge | `GET/PUT /privacy/consent`, `export`, `DELETE /privacy/my-data` | Strict JWT user ownership enforcement | Saves DPDP switches, masks coords, cascades deletion |

---

## 15.2 Page 1: Login Studio (`/login`) — `LoginPage.jsx`

### P1 Purpose, Audience, URL & Access Rules
`/login` serves as the public authentication entry portal (`http://localhost:5173/login`) for evaluators, developers, and end users. Any visitor without an active JWT lands here automatically. **What this page does NOT do:** It does not reveal plaintext passwords in UI hints, run model inference locally, or load heavy Deck.gl/Recharts visualization libraries (deferred until `/predict` or `/dashboard` mounts `[measured by us]`).

### P2 Annotated Desktop View

![Annotated Login Studio Desktop Screenshot (1440x900@2x)](fig:sc-login)

| Callout # | UI Element / Region | Selector Verified in Playwright | User Effect & Backend Action |
| :---: | :--- | :--- | :--- |
| **1** | Email Input | `input[type="email"]` | Sets controlled email credential state |
| **2** | Password Input | `input[type="password"]` | Masked credential entry paired with visibility eye toggle |
| **3** | Sign In Submit Button | `button[type="submit"]` | Submits `POST /auth/login`; navigates to `/predict` on `200` |
| **4** | Create Account Link | `a[href="/register"]` | Client-side transition to `/register` |
| **5** | Demo Persona Quick Cards | `button:has-text("Aarav Sharma")` | Issues 1-click `POST /auth/demo-switch/{id}` for local personas (`1–5`) |

### P3 Control-by-Control Table
- **`input[type="email"]` / `input[type="password"]`:** Live validation rejects empty submission prior to network call.
- **Show/Hide Password (`Eye` / `EyeOff`):** Flips input `type` between `password` and `text` locally with zero network calls.
- **`button[type="submit"]` (`Sign In`):** Calls `POST /auth/login`; displays loading spinner while authenticating and routes to `/predict`.
- **Quick Persona Switch Buttons (`demoUsers`):** Calls `POST /auth/demo-switch/{id}`, logs toast `Session initialized as <Name>`, and opens `/predict`.
- **Link `/register`:** Navigates without reloading page.

### P4 Data Dictionary (`GET /auth/demo-users` & `POST /auth/login`)
Renders `GeoCanvasBackdrop` animated polyline artwork on desktop columns 1–7 (`lg:col-span-7`, hidden on mobile `< 1024 px`), plus fetched persona metadata (`id`, `name`, `archetype`, `area`, `checkin_count` badge where `0 visits` displays amber indicator). Auth response returns `access_token` (JWT string) and `user` profile (`id`, `name`, `city`, `checkin_count`).

### P5 States & Recovery
- **Loading:** Submit button disables cleanly (`loading === true`) to prevent duplicate POST calls.
- **Validation Error:** Inline red error strip renders `Please enter both email and password.` before firing HTTP traffic.
- **Bad Credentials / 429 Cooldown:** API errors (`401 Invalid credentials` or `429 Rate limit exceeded` above `20/min`) display calmly in `#formError` without erasing the user's typed email.

### P6 Behind the Scenes (`POST /auth/login`)
Mounting `/login` executes `GET /auth/demo-users` (~`9.0 ms` `[measured by us]`). Clicking Sign In triggers `POST /auth/login` (verified cached logins resolve in `3.7 ms` p50 `[measured by us]`), stores the JWT, triggers `GET /privacy/consent` inside `AuthContext`, and lazy-loads `PredictionPage`.

### P7 Deep Mini-Chapter: GeoCanvasBackdrop vs Heavy WebGL Isolation
Unlike `/predict` and `/map` which load `1,075 kB` MapLibre and `979 kB` Deck.gl shaders (`docs/PERFORMANCE_DIAGNOSIS.md`), `/login` intentionally renders a pure lightweight HTML5 canvas background (`GeoCanvasBackdrop.jsx`) inside the `92.68 kB` entry flow (`27.47 kB` gzip `[measured by us]`). Visually it conveys metropolitan trajectories across dark slate geometry immediately at `60 fps` while holding zero WebGL contexts—preserving GPU memory slots strictly for authenticated map routes and letting `/login` pass first paint offline in `< 100 ms` cleanly.

### P8 Accessibility Verified
Keyboard `Tab` advances logically from email → password → eye toggle → submit → register link → demo cards; standard `<label>` and `<input type="email|password">` semantics assist browser autofill (`>= 44 px` vertical touch targets verified). Gap: Screen-reader `aria-live` announcement on inline `#formError` could be hardened further with explicit `role="alert"`.

### P9 How to Demo This Page
1. Open `http://localhost:5173/login`.
2. Point out the lightweight canvas hero on left and fast persona cards on right.
3. Log in with curated NYC account `NYC_10` (or click a Bengaluru demo persona to showcase instant switch) and announce: *"Login validates locally in under 4 ms with HS256 JWT auth, keeping zero cloud state before launching our 3D Prediction Studio."*

---

## 15.3 Page 2: Account Registration (`/register`) — `RegisterPage.jsx`

### P1 Purpose, Audience, URL & Access Rules
Public self-service provisioning page (`http://localhost:5173/register`) letting visitors create isolated SQLite accounts (`0` prior history) to verify genuine cold-start handling and test cascade data deletion (`DELETE /privacy/my-data`) without altering Foursquare benchmark users. **What this page does NOT do:** It never assigns custom cities manually at signup and does not pre-populate fake check-ins.

### P2 Annotated Desktop View

![Annotated Account Registration Desktop Screenshot (1440x900@2x)](fig:sc-register)

| Callout # | UI Element / Region | Selector Verified | Effect & Endpoint |
| :---: | :--- | :--- | :--- |
| **1** | Full Name Input | `input[type="text"]` | Display handle stored in `users.name` |
| **2** | Email Input | `input[type="email"]` | Unique login key stored in `users.email` |
| **3** | Password Input | `input[type="password"]` | Must satisfy `length >= 6` check prior to POST |
| **4** | Create Account Button | `button[type="submit"]` | Executes `POST /auth/register`, sets JWT, routes to `/predict` |

### P3 Control-by-Control Table
All four inputs execute client validation (`All fields required`, `Password must be at least 6 characters`), toggle password mask cleanly via `Eye`/`EyeOff`, dispatch `POST /auth/register` on submit, and link directly back to `/login`.

### P4–P6 Data Dictionary, States & Backend Trace
Response returns freshly inserted `user.id` (`> 2687`), initial `access_token`, and initialized default opt-in consent row inside SQLite `user_consents`. Newly registered users start with `checkin_count = 0`; landing immediately on `/predict` automatically demonstrates out-of-coverage cold-start fallback rankings without hallucinating personalized trajectory priors. Rate-limited above `20/min` via `slowapi`.

### P7 Deep Mini-Chapter: Safe Throwaway Provisioning for Privacy Demos
Because deleting one of the 2,682 Foursquare accounts via `/privacy` (`DELETE /privacy/my-data`) permanently drops real test check-ins from `data/nextloc.db`, `/register` provides essential test hygiene: faculty reviewers or demo presenters register a fresh ephemeral account in two seconds, inspect its `0-history` cold-start fallback on `/predict`, add a manual check-in on `/map`, inspect anonymized CSV export on `/privacy`, and then execute `Purge Footprint` cleanly leaving the 231,796 curated records intact.

### P8–P9 Accessibility & Demo Script
Maintains identical accessible form focus order and `>= 44 px` hit boxes to `/login`. **3-Step Demo:** Fill throwaway Name/Email/Password (`>= 6` chars) → Submit → Observe immediate `/predict` redirect showing `COLD START` fallback, noting *"New accounts provision cleanly inside SQLite WAL and drop safely into popularity fallback until visits accrue."*

---

## 15.4 Page 3: Prediction Studio (`/predict`) — `PredictionPage.jsx`

### P1 Purpose, Audience, URL & Access Rules
Primary AI inference workspace (`http://localhost:5173/predict`), JWT protected. Lets reviewers inspect real v3.0 3-way ensemble rankings (`Top-3`/`5`/`10`), compare models side-by-side (`Model Duel`), run spatial (`Teleport`) and temporal (`What-If`) counterfactuals, read TreeSHAP attributions, inspect the 30-key backend feature dictionary (`37 Features` UI drawer label / Feature Inspector), and submit accuracy feedback to SQLite. **What this page does NOT do:** It does not train new gradient trees in the browser or compute TreeSHAP on `Markov+User` / `LocationGRU` weights.

### P2 Annotated Desktop & Mobile Views

![Annotated Prediction Studio NYC_10 Desktop Screenshot (1440x900@2x)](fig:sc-predict-nyc)

![Prediction Studio Tokyo TKY_1 City Anchoring Screenshot (1440x900@2x)](fig:sc-predict-tky)

![Prediction Studio Cold-Start Out-of-Coverage Screenshot (1440x900@2x)](fig:sc-predict-cold)

![Prediction Studio Responsive Mobile Viewport (375x812@2x)](fig:sc-predict-mobile)

| Callout # (Fig NYC) | Control Label | Selector Verified | Interactive Effect & Backend API |
| :---: | :--- | :--- | :--- |
| **1** | Model Duel Toggle | `button:has-text("Model Duel")` | Switches single-model view to parallel `v1.0` vs `v2.0` duel request |
| **2** | Model Adapter Selector | `select` | Overrides active adapter (`default`, `v1.0`, `v2.0`, `v3.0`) on `POST /predict` |
| **3** | Teleport Counterfactual Pill | `button:has-text("Teleport")` | Arms map click to override origin `(lat, lon)` counterfactual coordinates |
| **4** | Top-K Pill Selector | `button:has-text("3" \| "5" \| "10")` | Sets `top_k` query depth cleanly |
| **5** | Context Feature Drawer | `button:has-text("37 Features")` | Opens slide-over `FeatureInspectorDrawer` showing backend `context_features` JSON |
| **6** | Run Inference Button | `button:has-text("Run Inference")` | Fires `POST /predict` with `include_shap=true` & active parameters |
| **7** | What-If Temporal Slider | `button:has-text("Animate Day")` | Opens/plays 24-hour local clock sweep, firing debounced `POST /predict` |
| **8** | Ranked Destinations Stream | `text=Ranked Destinations` | Clickable Rank `1..K` cards highlighting corresponding 3D column & arc on map |
| **9** | SHAP Explainability Waterfall | `text=SHAP Explainability Waterfall` | Positive (green) vs negative (rose) TreeSHAP bars from `xgb_model.ubj` |
| **10** | Feedback Loop Widget | `button:has-text("Wrong Destination")` | Posts ground-truth binary accuracy/correction (`POST /feedback`) |

### P3 Control-by-Control Reference
All top HUD controls (`Model Duel`, `<select>` version override, `Teleport` + `Reset Origin`, `Top-K` `3`/`5`/`10` toggles, `Feature Drawer`, `Run Inference`) synchronize reactive React params inside `PredictionPage.jsx`. Hovering or clicking any card in `PredictionRankList` updates `selectedPrediction` / `hoveredPlaceId`, flying the MapLibre camera smoothly toward that POI and updating `ExplanationPanel` context.

### P4 Data Dictionary (`POST /predict` Response Payload)
| Field Shown on Screen | JSON Path | Unit / Type | Meaning |
| :--- | :--- | :--- | :--- |
| Rank & Venue Title | `predictions[i].rank`, `.name` | Integer `1..K`, string | Ranked destination candidate from 600-venue catalog (or city popular fallback) |
| Confidence Percentage | `predictions[i].probability` | Percent (`p × 100`, 1 dec) | Calibrated ensemble softmax probability (e.g. `46.1%`) |
| Distance from Current | `predictions[i].distance_km` | Kilometers (`km`) | Haversine distance from active origin `(lat, lon)` |
| City Telemetry Tag | `MapCameraHUD` (`NYC-3D` / `TKY-3D` / `GEO-3D`) | Label + coords | Active viewport anchor, pitch (`45°`), bearing, zoom |
| Context Key Count | `context_features` (`30` keys backend / UI label) | Mixed scalars | Elapsed `time_since_last`, `dist_from_prev`, local hour/dow, user train stats |
| SHAP Driver Contribution | `predictions[i].shap_values` | Log-odds push | Signed additive TreeSHAP weight on Rank 1 (`xgb_model.ubj` component) |

### P5 States: Loading, Empty, Cold-Start, Error, Rate-Limited
- **Loading:** Displays `SkeletonLoader` cards inside the right Spatial Intelligence Stream dock (`390 px` desktop / collapsible mobile sheet) while retaining map camera interactivity.
- **Out-of-Coverage (`COLD START`):** Logged-in Bengaluru demo users (`user_id=1..5`) receive `is_cold_start = true`, rendering an amber `COLD START` pill (`PredictControls.jsx:225`) paired with city/global popularity fallback rankings instead of uncalibrated NYC/Tokyo predictions.
- **Empty & Error Recovery:** Zero returned predictions renders `EmptyState` with a `Run Inference` action button; HTTP `5xx` or `429` renders `ErrorBanner` with inline `Retry` (`< 30 s` cooldown text).

### P6 Behind the Scenes Network Flow
Initial mount queries `GET /history/{id}?limit=1` (anchored origin coordinates) + `POST /predict` (`16.60 ms` p50 model time without SHAP, `225.96 ms` p50 with `include_shap=true` `[measured by us]`). Teleporting or scrubbing What-If timestamps cancels stale requests cleanly via `AbortController` and debounces slider emissions by `300 ms`. Feedback clicks execute `POST /feedback` (`HTTP 201`, ~`6.5 ms` `[measured by us]`) and invalidate `/metrics/error-analysis` cache.

### P7 Deep Mini-Chapters (Prediction Studio Core Features)
#### Top-K Extruded Prediction Pins & Parabolic Arcs
Using Deck.gl `ColumnLayer` and `ArcLayer`, every candidate venue rises vertically in height proportional to its softmax probability $\hat{p}_i$ (`0..1`), joined back to the origin GPS anchor by color-graded parabolic flight arcs (bright emerald `#10b981` for Rank 1, cyan-teal fades for Ranks 2–5). Selecting card #2 dynamically emphasizes that arc cleanly while rotating `MapLibre` pitch smoothly—letting reviewers visually contrast competing hubs (such as Manhattan vs Queens stations for `NYC_10`).

#### SHAP Explainability Waterfall & Interpretation Scope
`ExplanationPanel.jsx` sorts the highest-magnitude positive and negative additive contributions returned by XGBoost `pred_contribs=True` on demand (`209.37 ms` p50 overhead `[measured by us]`). Positive green bars push predicted probability toward the selected candidate (often `user_top_place` or `lon`/`lat`), while rose bars push away. Crucially, UI help labels clarify what TreeSHAP leaves unattributed: `Markov+User` transition priors (`0.60` weight) and `LocationGRU` hidden activations (`0.20`) participate via linear probability mixing rather than tree paths.

#### Feedback Loop Storage (`POST /feedback`)
Every `Accurate` vs `Wrong Destination` click writes a structured row into SQLite `feedback` linked to `prediction_id`, immediately incrementing live dashboard accuracy telemetry and invalidating the 30-second `/metrics/error-analysis` cache—demonstrating full closed-loop human-in-the-loop tracking without mutating static v3.0 `.ubj`/`.pt` files.

### P8 Accessibility & P9 Demo Walkthrough
Keyboard `Enter` / `Space` triggers all buttons cleanly, map controls expose text labels (`Teleport`, `Model Duel`, `Run Inference`), and mobile `375×812` layouts stack cleanly with zero horizontal overflow (`predict_mobile.webp`). **Demo:** (1) Log in `NYC_10`; (2) Note Midtown `NYC-3D` HUD and Rank #1 `46.1%` prediction; (3) Click `Teleport` on lower Manhattan and click map to show prediction ranking shift dynamically; (4) Click `Run Inference` -> inspect `SHAP Explainability Waterfall`; (5) Switch quickly to `TKY_1` to prove dynamic `TKY-3D` anchoring!

---

## 15.5 Page 4: History Map & Trajectory Replay (`/map`) — `HistoryMapPage.jsx`

### P1 Purpose, Audience, URL & Access Rules
Spatial history explorer (`http://localhost:5173/map`), JWT protected, letting users inspect up to `150–1,000` chronological check-ins in 3D, search all curated venues, scan nearby POIs via coordinates, log manual test check-ins, scrub animated trajectories, and monitor `/ws/location/{user_id}` live WebSocket location radar pings. **What this page does NOT do:** It does not alter training `split` partitions (`split='train'` vs `'test'`) during manual demo check-ins or perform automated GPS background tracking when DPDP `location_tracking` consent is turned off.

### P2 Annotated Desktop & Mobile Views

![Annotated History Map NYC_10 Desktop Screenshot (1440x900@2x)](fig:sc-map-nyc)

![History Map Responsive Mobile Viewport (375x812@2x)](fig:sc-map-mobile)

| Callout # | Control Label | Selector Verified | Action & API Call |
| :---: | :--- | :--- | :--- |
| **1** | Venue Search Input | `input[placeholder*="Search venue" i]` | `180 ms` debounced `GET /places/search?q=...` dropdown jump |
| **2** | Radar Scan Pill | `button:has-text("Radar Scan")` | Arms map click to fetch `GET /places/nearby?lat=...&lon=...` (`NearbyRadarCard`) |
| **3** | Filters Toggle | `button:has-text("Filters")` | Reveals category, start/end date, weekday, and visit limit controls |
| **4** | Manual Check-in | `button:has-text("Check-in")` | Opens `ManualCheckinModal` posting `POST /checkin` |
| **5** | 3D Telemetry HUD | `text=NYC-3D` | Displays live city tag, center coordinates, zoom, pitch, and FPS status |
| **6** | Timeline / Live Radar Tabs | `button:has-text("Live Radar")` | Toggles between chronological visit list & live WebSocket ping panel |
| **7** | Trajectory Replay Bar | `button[title="Show All Visits"]` | Play/Pause/Scrub chronological progression & camera Follow Cam (`~22 fps` cap) |

### P3–P6 Controls, Data, States & Live Socket Flow
Search hits `GET /places/search` (`~4.9 ms` `[measured by us]`). Selecting a search hit centers the camera and optionally pre-fills `ManualCheckinModal`. Enabling `Filters` updates query constraints on `GET /history/{id}` (`~12.6 ms` `[measured by us]`). Inside `Timeline`, clicking any historical card scrolls highlights and animates map focus cleanly (`computeCenterAndZoom` bounds). Under `Live Radar`, the singleton `WebSocketContext` opens exactly **1** connection per `user_id` (`/ws/location/{user_id}`), throttling live simulated prediction updates to `>= 3.5 s` intervals (`docs/PERFORMANCE_DIAGNOSIS.md`). Disabling consent on `/privacy` locks out auto-capture cleanly with clear status notices.

### P7 Deep Mini-Chapters: Trajectory Replay Scrubber (~22 fps Fix) & Nearby Radar
In early development, `HistoryMapPage.jsx`'s `requestAnimationFrame` clock called `setTripsTime()` 60 times per second, triggering full React tree reconciliation across hundreds of DOM cards (`PERFORMANCE_DIAGNOSIS.md`). Throttling React state increments to `~22 fps` (`>= 45 ms` accumulator intervals) reduced frame reconciliations by **64%** while preserving silky Deck.gl `TripsLayer` light trails across Manhattan and Tokyo streets. Clicking **Radar Scan** drops a spatial probe on any coordinate, calling `GET /places/nearby` (`~5.9 ms` `[measured by us]`) to list intersecting neighborhood venues with Haversine distance badges.

### P8–P9 Accessibility & Demo Script
All top toolbar pills and Replay controls keep keyboard navigation focus rings, contrast above `4.5:1`, and mobile responsive sheet stacking (`map_mobile.webp`, zero horizontal scroll). **Demo:** Search `Train Station` in top bar → Click `Filters` to filter category → Hit `Play` on `Trajectory Replay Bar` to animate neon commuter paths across Manhattan!

---

## 15.6 Page 5: Mobility DNA Studio (`/insights`) — `InsightsPage.jsx`

### P1 Purpose, Audience, URL & Access Rules
Behavioral analytics workspace (`http://localhost:5173/insights`), JWT protected, transforming up to `1,000` user check-ins into personal predictability bounds, hour-of-day rhythm heatmaps, and Markovian origin-destination transition graphs client-side. **What this page does NOT do:** It does not call heavy backend XGBoost inference routes or persist derived plots to disk.

### P2 Annotated Desktop View

![Annotated Mobility DNA Studio Desktop Screenshot (1440x900@2x)](fig:sc-insights)

| Callout # | Control Label | Selector Verified | Effect & Computation |
| :---: | :--- | :--- | :--- |
| **1** | Re-compute DNA Button | `button:has-text("Re-compute DNA")` | Refetches `GET /history/{id}?limit=1000` & recomputes stats client-side |
| **2** | Predictability Index Ring | `text=Predictability Index` | Renders upper-bound predictability % derived from Shannon sequence entropy |
| **3** | 7×24 Circadian Rhythm Matrix | `text=7×24 Circadian Rhythm Matrix` | Interactive weekday × hour grid; clicking any slot routes to `/predict?simDay&simHour` |
| **4** | Origin → Destination Transition Ribbons | `text=Origin → Destination Transition Ribbons` | Custom SVG bipartite flow graph showing highest $P(B \mid A)$ empirical corridors |

### P3–P6 Data Dictionary, States & Client Math
`frontend/src/utils/mobilityAnalytics.js` (covered directly by our **5 Vitest unit tests** `[measured by us]`) ingests historical check-in arrays and calculates empirical Shannon entropy $H = -\sum p_i \log_2 p_i$, normalized uncertainty ratio, `7 × 24` weekday-by-local-hour density buckets, and top empirical pairwise transitions. Cold-start accounts (`0` visits) cleanly fall back through `createColdStartAnalytics()` without `NaN` division errors.

### P7 Deep Mini-Chapter: Deep-Linking From Circadian Cells to Counterfactual Inference
Rather than acting as passive wall art, every populated `(day, hour)` tile inside the `7×24 Circadian Rhythm Matrix` doubles as a counterfactual launcher: clicking Tuesday `18:00` navigates cleanly to `/predict?simDay=1&simHour=18`, pre-loading Prediction Studio's What-If Temporal Scrubber at that exact clock offset so users observe live how `hour_sin`, `hour_cos`, and `time_bucket` alter rank probabilities.

### P8–P9 Accessibility & Demo Script
Header badges and clean contrast ratios highlight active sample volume (`verified visits`) clearly. **Demo:** Point out high Predictability Index on `NYC_10`, hover two prominent Station-to-Station Transition Flow Ribbons, then click a `7×24` evening cell to jump directly into `/predict` counterfactual mode!

---

## 15.7 Page 6: Model Telemetry & Operations Dashboard (`/dashboard`) — `DashboardPage.jsx`

### P1 Purpose, Audience, URL & Access Rules
Engineering mission-control dashboard (`http://localhost:5173/dashboard`), JWT protected, organizing quantitative model benchmarks, `< 300 ms` latency telemetry, zero-downtime hot-swapping, batch scoring, drift gauges, and error slicing across four dedicated sub-tabs. **What this page does NOT do:** It does not retrain gradient trees or backpropagate GRU weights online—`Rebuild Local Feature Store` recalculates `feature_store` aggregates over existing training check-ins only.

### P2 Annotated Desktop Screenshots (All 4 Dashboard Tabs)

![Annotated Dashboard Tab 1 — Benchmarks & A/B Screenshot (1440x900@2x)](fig:sc-dash-bench)

![Annotated Dashboard Tab 2 — System Telemetry <300ms SLA Screenshot (1440x900@2x)](fig:sc-dash-tel)

![Annotated Dashboard Tab 3 — Model Ops & Batch Runner Screenshot (1440x900@2x)](fig:sc-dash-ops)

![Annotated Dashboard Tab 4 — Data Drift PSI & Error Analysis Screenshot (1440x900@2x)](fig:sc-dash-drift)

### P3 Control-by-Control & Tab-by-Tab Matrix
| Tab & Callout # | UI Control | Selector Verified | Endpoint / State Mutation |
| :--- | :--- | :--- | :--- |
| **Benchmarks #1–2** | KPI Card Strip & Pill Tabs | `text=Active Adapter` / `Live Telemetry` | Renders live 5-KPI summary (`Active`, `p95`, `Accuracy`, `PSI Drift`, `RPS`) + switches tab |
| **Benchmarks #3** | Offline Benchmark Chart | `text=Offline Benchmark Comparison` | Recharts grouped bar comparison across all `7` saved model rows (`/metrics`) |
| **Benchmarks #4** | A/B Experimentation Toggle | `button:has-text("A/B Splitting")` | Toggles cohort traffic routing (`POST /admin/model-version` A/B flags) |
| **Telemetry #1–3** | SLA Stream, Percentiles & Poll | `Poll Now` button | Fires `GET /system/telemetry` (`4.1 ms` `[measured by us]`), plots rolling 20 polls vs `300 ms` budget |
| **Ops #1** | Model Version Hot-Swap | `text=Model Version Hot-Swap` | Swaps active inference adapter (`v1.0`, `v2.0`, `v3.0`) cleanly via `POST /admin/model-version` |
| **Ops #2** | Rebuild Local Feature Store | `button:has-text("Rebuild Local Feature Store")` | Executes idempotent `split='train'` aggregation (`POST /admin/retrain-trigger`) |
| **Ops #3** | Batch Prediction Runner | `button:has-text("Run Batch")` | Runs `POST /predict/batch` (non-SHAP multi-query batch) and renders output table |
| **Drift #1–3** | PSI Gauge, Re-evaluate & Errors | `button:has-text("Re-evaluate Drift")` | Queries `GET /system/drift` (`2.1 ms` `[measured by us]`) & `GET /metrics/error-analysis` (`2.2 ms`) |
| **Top Utility** | Export Telemetry Archive | `Export Report` header action | Downloads combined metrics/telemetry/drift/error + `30`-item Wiretap JSON snapshot |

### P4–P6 KPI Formulas, Caching & States
All five top KPI cards hydrate from `GET /metrics` (`~7.6 ms`) and `GET /system/telemetry` (`~4.1 ms`): `Active Adapter` (`v3_ensemble`), `Latency p95` (trailing window p95 vs `300 ms` SLA), `Ensemble Acc@5` (`69.28%` verified test baseline), `PSI Drift Score` (`< 0.10` healthy / `0.10–0.25` monitor / `>= 0.25` shifted), and `Requests Tracked`. Module-level client caches (`_cachedDashboardMetrics`, `_cachedDashboardTelemetry`) eliminate blank skeletons when switching routes while server `30 s`/`60 s` TTL caches protect SQLite from full table scans (`84×` speedup on `/metrics/error-analysis` `[measured by us]`).

### P7 Deep Mini-Chapters: All 4 Tabs in Practice
#### Tab 1 (`Benchmarks & A/B`) & `Offline Benchmark Comparison`
Displays side-by-side grouped bars for `MostFrequent`, `Markov-1`, `Markov+User`, `XGBoost`, `GRU`, `Ens(XGB+GRU)`, and `Final 3-Way Ensemble` alongside live database prediction accuracy counters and A/B cohort controls (`services/ab_testing.py`), where `id >= 10` Foursquare users stay cleanly isolated from local test traffic.

#### Tab 2 (`Live Telemetry <300ms SLA`)
Visualizes a rolling `20-sample` AreaChart comparing real-time latency percentiles (`p50`, `p95`, `p99`) against a red dashed `300 ms` ceiling line—confirming non-SHAP inference at `16.60 ms` p50 leaves nearly `18×` safety margin below interactive latency thresholds `[measured by us]`.

#### Tab 3 (`Model Ops & Batch Runner`)
Empowers presenters to downgrade live inference from `v3.0 Ensemble` down to `v1.0 MostFrequent` or `v2.0 Markov` in real time (`POST /admin/model-version`), rebuild train-only SQLite aggregates, or dispatch rapid un-SHAPed batch lists (`POST /predict/batch`) without server restarts.

#### Tab 4 (`Data Drift & Error Analysis`)
Renders a custom semicircular SVG gauge for `PSI` (hourly baseline vs active incoming check-in distribution) plus categorical `TVD` and unseen-place rates alongside `Per-User Prediction & Error Analysis` tables slicing live feedback hits cleanly.

### P8–P9 Accessibility & Demo Script
All four tab pills support keyboard focus and clear active color+underline state indicators (`>= 4.5:1`). **Demo:** Open `/dashboard` → Highlight the `69.28%` Final Ensemble bar leading `Acc@5` → Click `Live Telemetry` (`p95 < 20 ms` well under `300 ms`) → Click `Drift & Errors` (`Re-evaluate Drift` on `NYC_10`/`TKY_1`)!

---

## 15.8 Page 7: Privacy & Local Data Vault (`/privacy`) — `PrivacyConsentPage.jsx`

### P1 Purpose, Audience, URL & Access Rules
Dedicated privacy governance dashboard (`http://localhost:5173/privacy`), JWT protected, translating Indian DPDP Act 2023 consent, data portability, anonymization, and erasure rules directly into live SQLite operations. **What this page does NOT do:** It never uploads telemetry to third-party auditors or silently retains deleted user check-ins inside shadow backups.

### P2 Annotated Desktop View

![Annotated Privacy & Local Data Vault Desktop Screenshot (1440x900@2x)](fig:sc-privacy)

| Callout # | Control Label | Selector Verified | Effect & Backend Endpoint |
| :---: | :--- | :--- | :--- |
| **1** | Location Tracking Switch | `button[role="switch"]` | Toggles foreground GPS / tracking flag cleanly (`AuthContext`) |
| **2** | Commit Consent Policy | `button:has-text("Commit Consent Policy")` | Persists all three consent flags (`PUT /privacy/consent`) |
| **3** | Sanitized CSV Export | `button:has-text("Sanitized CSV")` | Streams anonymized check-in CSV (`GET /history/{id}/export?anonymize=true`) |
| **4** | Purge Footprint | `button:has-text("Purge Footprint")` | Confirmation-gated cascading deletion (`DELETE /privacy/my-data`) |

### P3–P6 Controls, Audit Table & Safeguards
Alongside `Location Tracking`, secondary `button[role="switch"]` toggles govern `Background Collection` and `Analytics Sharing`. Clicking `Sanitized CSV` triggers an instant browser download stripping account emails, hashing user tokens, and coarsening `lat`/`lon` coordinates, whereas adjacent `Full JSON Archive` invokes `GET /privacy/export` for full data portability. Clicking `Purge Footprint` opens a blocking two-step confirmation dialog before invoking atomic cascading deletion—clearing user rows safely across five SQLite tables and resetting browser auth state cleanly.

### P7 Deep Mini-Chapters: Safe Verification & Detailed Interactive Flows on `/privacy`
Because executing `Purge Footprint` on `NYC_10` or `TKY_1` deletes curated check-ins from `data/nextloc.db`, live faculty walkthroughs follow a clean safety boundary: (1) inspect consent toggles and run `Sanitized CSV` safely on any user (read-only export); (2) either stop after opening the confirmation prompt on curated accounts or run actual deletion only inside a disposable `/register` demo session! Practically, understanding how consent toggles interact with session storage clarifies why privacy enforcement stays resilient across reloads: `PrivacyConsentPage.jsx` dispatches updated consent flags through `PUT /privacy/consent`, waits for committed SQLite confirmation before flipping the UI switch state cleanly via `AuthContext`, and renders inline timestamp provenance confirming when policy bits last synced locally. Meanwhile, exporting full portability archives (`GET /privacy/export`) packages profile properties, consent history, check-in timestamps, and prediction responses strictly for the authenticated bearer principal (`current_user.id`) so cross-user scraping via predictable URL tampering fails cleanly with HTTP `403` authorization rejection.

In everyday academic reviews, demonstrators often combine `/register`, `/map`, and `/privacy` into a single sixty-second end-to-end audit narrative: first provision a zero-history disposable identity on `/register`, land on `/predict` to witness `COLD START` popularity fallback with honest zero personalized confidence, navigate to `/map` to insert one synthetic neighborhood visit via `POST /checkin`, jump to `/privacy` to export an anonymized CSV and verify truncated spatial precision (`lat`/`lon` rounded safely), and finally click `Purge Footprint` inside the confirmation dialog—proving `DELETE /privacy/my-data` cleans all five SQLite tables atomically while preserving every Foursquare curated user intact!

### P8–P9 Accessibility & Demo Script
Standard `role="switch"` with `aria-checked` state attributes make every toggle screen-reader discoverable (`>= 44 px` clickable pill widths), while confirmation modals trap focus cleanly and expose high-contrast danger styling (`border-rose-500`) distinct from routine opt-in actions. **Demo:** Toggle `Background Collection` → Click `Commit Consent Policy` → Download `Sanitized CSV` and open preview to show coarsened coordinates and hashed user IDs, keeping `data/nextloc.db` cleanly preserved!

## 15.9 End-to-End Frontend Quality, Responsive Breakpoints & Error Handling Verification

Across all seven primary routes (`/login`, `/register`, `/predict`, `/map`, `/insights`, `/dashboard`, and `/privacy`), responsive CSS Grid and Tailwind breakpoint rules adapt cleanly from wide `1440×900` desktop laboratory displays down to `768 px` tablet viewports and compact `375×812` mobile viewports (`predict_mobile.webp`, `map_mobile.webp`). On desktop screens, side-by-side split canvases hold persistent navigation chrome on the left rail, primary interactive WebGL geometry across the central stage, and scrolling data drawers along the right margin without clipping charts or hiding map HUD labels. Below `768 px`, multi-column docks fold cleanly into full-width bottom sheets and top collapsible hamburger menus inside `AppLayout.jsx`, ensuring horizontal document widths stay strictly locked to viewport width (`0 px` overflow measured across automated Playwright audits `[measured by us]`) with clickable control targets keeping minimum `>= 40–44 px` touch geometry.

Equally critical for multi-hour live demonstrations is graceful fault containment across network hiccups, database concurrency contention, and rapid browser tab switching. Every route wraps complex Recharts SVGs and MapLibre WebGL contexts inside dedicated React `<ErrorBoundary>` shields paired with localized retry actions—so a graphics context reset never collapses surrounding header controls or drops JWT credentials. Rate-limited auth bursts (`> 20 req/min`), expired JWT tokens (`401`), or slow SQLite locks (`503 DB_BUSY`) surface informative toast notifications and actionable status banners with clean exponential backoff guidance rather than silent console errors. Paired with our automated screenshot annotations (`14` desktop and mobile WebP captures totaling just `800.7 KB` `[measured by us]`), every interactive widget described across Section 15 has been exercised live on Chromium against the running FastAPI backend.

## 15.10 Page-by-Page Navigation, Empty States & Operational Playbook Summary

Reviewing all seven routes side by side clarifies how visual layout constraints map directly onto backend contracts without silent state mismatches. First, **authentication boundaries stay airtight:** unauthenticated browser tabs visiting `/predict`, `/map`, `/insights`, `/dashboard`, or `/privacy` hit `ProtectedRoute` inside `App.jsx` cleanly and bounce back to `/login` before executing any data fetch, preventing `401 Unauthorized` bursts in Chrome developer tools. Second, **dynamic city synchronization operates continuously:** whether the presenter logs in via `/login` email forms, switches personas cleanly using `DemoUserSwitcher` in the top navigation chrome, or jumps accounts inside the `⌘K` Command Palette, React updates `AuthContext` atomically and clears stale component caches—immediately recalculating `userCity` (`NEW YORK (NYC)`, `TOKYO (TKY)`, or Bengaluru) so 3D cameras, coordinate HUDs, and default inference origins reflect the active identity cleanly without stale Manhattan pins lingering over Tokyo tiles.

Third, **empty and zero-history edge states never show raw console exceptions:** when inspecting a newly registered `/register` account or the Bengaluru cold-start user on `/insights` (`createColdStartAnalytics()`), `/map` (no historical polyline segments yet), or `/predict` (no personal matrix entries in `markov_user_tables.npz`), every route swaps gracefully into explicit educational banners (`COLD START` pill on `/predict`, helpful zero-visit guidance on `/map` and `/insights`). Fourth, **multi-step faculty demonstrations remain crisp under strict five-minute or ten-minute clocks:** using the top-bar `DemoUserSwitcher` and `⌘K` quick navigator eliminates tedious manual form typing during live Q&A sessions, letting presenters pivot instantaneously between New York transit commuters (`NYC_10`), dense Tokyo rail riders (`TKY_1`), out-of-coverage cold-start behavior (`Demo User`), and telemetry drilldowns inside `/dashboard`.

### Detailed Troubleshooting Checklist for Live Website Demonstrators
- **Symptom: `/predict` renders empty cards or stale city coordinates right after database swap.** Solution: Verify FastAPI `/health` returns `2,687` users and `640` places, log out cleanly via the top-right `Sign Out` button to flush `localStorage` tokens and module-level caches (`_cachedDashboardMetrics`, `_cachedHistory`), and sign back in as `NYC_10` or `TKY_1`.
- **Symptom: WebSocket `Live Radar` indicator displays disconnected badge during browser idle sleep.** Solution: Toggle the `Live Radar` sub-tab once inside `/map`; `WebSocketContext` exponential backoff reconnects `/ws/location/{user_id}` automatically while strictly tearing down stale overlapping sockets server-side in `ws.py`.
- **Symptom: Rapid automated tests trigger `429 Rate limit exceeded` during multi-user login checks.** Solution: Remember authentication routes deliberately cap bursts at `20/min` (`slowapi`) even after global routes lifted to `600/min`; pause slightly between distinct credential logins or inspect `X-Request-ID` timing cleanly inside `ApiWiretapDrawer (⌘J)`.
- **Symptom: Manual check-ins created during class demonstration appear inside aggregate history.** Solution: New `POST /checkin` rows append cleanly to SQLite with live demo timestamps without mutating offline `split='train'` `feature_store` snapshots; restore crisp baseline counts at any time via `scripts/db_backup.py`.

Every screenshot embedded across Sections 15.2 through 15.8 verifies real rendered DOM positions measured at `1440×900` desktop (`2×` Retina WebP) and `375×812` mobile viewports with zero mocked browser placeholders, proving complete end-to-end fidelity between documented interface controls and live source code `[measured by us]`. To aid independent inspection, every interactive button label matches exact text strings rendered inside JSX templates so automated browser checks and live audience walkthroughs locate the same DOM nodes consistently across sessions. Specifically, `/login` Persona cards target `Aarav Sharma`, `/predict` targets `Model Duel`, `Teleport`, `37 Features`, `Run Inference`, `Animate Day`, `SHAP Explainability Waterfall`, and `Wrong Destination`, `/map` targets `Search venues`, `Radar Scan`, `Filters`, `Check-in`, and `Live Radar`, `/insights` targets `Re-compute DNA`, `Predictability Index`, and `7×24 Circadian Rhythm Matrix`, `/dashboard` targets all four explicit tab buttons (`Benchmarks & A/B`, `Live Telemetry`, `Model Ops & Batch`, and `Drift & Errors`), and `/privacy` targets exact DPDP actions (`Commit Consent Policy`, `Sanitized CSV`, and `Purge Footprint`) without any dead UI elements `[measured by us]`.

### Detailed Accessibility Audit Summary & Known Screen-Reader Gaps
Across the seven web views, standard interactive buttons, navigation links (`<nav>`), text inputs, and consent toggle switches (`role="switch"`, `aria-checked`) obey visible contrast ratios (`>= 4.5:1` verified in light and dark modes), maintain keyboard `Tab` progression, and honor `prefers-reduced-motion` preferences where configured in animations. Similarly, clickable control heights (`>= 40–44 px` on primary inputs, buttons, and sidebar links) prevent cramped mobile interaction errors on `375×812` viewports. Known gaps are stated plainly so future accessibility audits know exact boundaries: first, 3D WebGL map markers rendered onto `<canvas>` by Deck.gl and MapLibre GL cannot expose semantic DOM focus directly to screen readers, so NextLoc duplicates every predicted destination and check-in inside accessible DOM sidebars (`PredictionRankList` and `HistoryMapPage` Timeline list) with text labels, probabilities, and click handlers. Second, toast alerts and inline `#formError` strips would benefit in a future UI pass from explicit `aria-live="polite"` / `role="alert"` landmarks to ensure assistive technology announces background API cooldown messages without shifting keyboard focus unexpectedly during typing `[measured by us]`.

---

### Key takeaways

- Every single route (`/login`, `/register`, `/predict`, `/map`, `/insights`, all four tabs on `/dashboard`, `/privacy`) plus `AppLayout`, `CommandPalette` (`⌘K`), `Demo Tour`, and `API Wiretap` (`⌘J`) is implemented in source and verified live via Playwright `[measured by us]`.
- Annotated screenshots confirm all UI controls visually at `1440×900@2x` alongside responsive `375×812@2x` mobile captures totaling `< 0.80 MB` across all **14 WebP assets** `[measured by us]`.
- Safety boundaries (`COLD START` on out-of-coverage accounts, on-demand TreeSHAP scope, and disposable-account rule for `Purge Footprint`) prevent misleading demos or corrupted DB counts.

### What could go wrong

- **Mutating live demo state during presentations:** Running manual `POST /checkin`, `POST /feedback`, or `DELETE /privacy/my-data` modifies SQLite rows interactively; keep `scripts/db_backup.py` ready to restore crisp pre-demo counts if desired.
- **Browser WebGL context depletion on restricted hardware:** Always inspect routes linearly through `AppLayout` links (`<AnimatePresence mode="wait">`) rather than spawning ten parallel `/predict` tabs simultaneously.

### Evidence

- Annotated visual assets & DOM box manifest: `report/src/assets/screenshots/*.webp` & `report/src/data/screenshots_meta.json` (`14` captures, `800.7 KB` total `[measured by us]`).
- Router & interactive component definitions: `frontend/src/App.jsx`, `frontend/src/pages/*.jsx`, `frontend/src/components/{layout,predict,map,insights,dashboard}/*.jsx`.
- Interactive frontend verification: `docs/evidence/phase0_playwright.txt` (`0` console errors, `0` page errors `[measured by us]`).
