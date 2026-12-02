# Section 13: Frontend Engineering (React 18, MapLibre 3D, Code Splitting & Themes)

> **In one sentence:** The React 18 / Vite SPA slices an initial `529.21 kB` bundle down to `92.68 kB` (`27.47 kB` gzip) through lazy route chunking `[measured by us]`, prevents browser GPU exhaustion with explicit `WEBGL_lose_context` disposal, and powers synchronized 3D/2D maps and dual themes across desktop and 375 px mobile viewports.

## 13.1 Bundle Code Splitting & Chunk Budget

Serving heavyweight mapping engines (`maplibre-gl`, `deck.gl`), animation primitives (`framer-motion`), and charting libraries (`recharts`) in a single entry bundle stalls initial load on `/login`. Configuring manual chunk boundaries and route-level `React.lazy()` imports across the seven SPA pages dropped initial JS weight by **`82.5%`** (`529.21 kB` → **`92.68 kB`** entry JS, `27.47 kB` gzip `[measured by us]`):

| Chunk / Route Tier | Lazy Loaded? | Purpose | Impact on Startup |
| :--- | :--- | :--- | :--- |
| `index` entry chunk (`92.68 kB` / `27.47 kB` gzip `[measured by us]`) | Initial | Router shell, AuthContext, API client, `/login`, `/register` | First paint loads without downloading WebGL shaders or chart SVGs |
| `maplibre-gl` + `deck.gl` spatial chunk | Lazy (`/predict`, `/map`) | 3D extruded trajectory columns, prediction arcs, radar scans | Loaded only after authentication onto spatial routes |
| `recharts` analytics chunk | Lazy (`/dashboard`, `/insights`) | Telemetry sparklines, benchmark grouped bars, latency distributions | Deferred until visiting operational analytics pages |

## 13.2 WebGL Context Lifecycle & City Camera Synchronization

Browsers typically cap concurrent active WebGL contexts at `8–16` instances before dropping frames or crashing canvases. Earlier React route switches unmounted `SpatialMap3D.jsx` without releasing underlying GPU textures, eventually blanking maps during rapid demo navigation (`PERFORMANCE_DIAGNOSIS.md`).

NextLoc eliminated both GPU and DOM node accumulation through four targeted mechanisms verified across multi-loop Playwright audits:

1. **Explicit GPU Loss Hook:** On unmount inside `SpatialMap3D.jsx`, cleanup explicitly acquires `gl.getExtension('WEBGL_lose_context')?.loseContext()` immediately after `map.remove()`, returning VRAM before `<AnimatePresence mode="wait">` mounts the next page.
2. **Coordinate-Driven FlyTo & Dynamic City Anchors:** `PredictionMap.jsx` and `MapCameraHUD.jsx` synchronize viewport pitch, zoom, bearing, and HUD city labels (`NYC-3D`, `TKY-3D`, `GEO-3D`) reactively to active user/venue coordinates (`user_id=6` centers on Midtown Manhattan `40.75°N, -73.99°W`; `user_id=657` centers on Tokyo `35.68°N, 139.76°E` `[measured by us]`).
3. **In-Memory API TTL Cache & Debouncing:** `frontend/src/services/api.js` caches idempotent GET payloads (`/history`, `/metrics`, `/system/telemetry`) briefly between tab switches, while `/predict` temporal sliders and search boxes apply `300 ms` input debouncing so scrubbing hours never stamps overlapping inference requests.
4. **Single-Socket & Wiretap Observability:** `WebSocketContext.jsx` opens at most one `/ws/location/{user_id}` stream per active user session and logs HTTP request/response metadata (`status`, `X-Request-ID`, `X-Process-Time-Ms`) into the collapsible `API Wiretap (⌘J)` drawer.

![React Route Chunking & WebGL Cleanup Lifecycle](fig:diag-frontend-lifecycle)

## 13.3 Responsive Dual-Theme Design System & Power Shortcuts

NextLoc supports instant CSS variable switching (`dark` obsidian charcoal vs `light` stone alabaster) across all routes, pairing high-contrast emerald (`#10b981`) and teal accents with WCAG-compliant text tokens (`slate`/`stone` scales), top navigation bar + quick-switch pill strip (`NYC_10`, `TKY_1`, Bengaluru cold-start user), mobile hamburger drawer at `< 768 px`, global **`⌘K` Command Palette**, interactive **`Demo Tour`**, and clean inline HTTP `429` cooldown notifications.

## 13.4 Error Boundaries, Accessibility & Client Telemetry Architecture

Because heavy third-party map canvases and animation libraries can throw hardware or WebGL driver errors on constrained laptops, every high-complexity visualization route (`/predict`, `/map`, `/dashboard`, `/insights`) wraps inside scoped React `ErrorBoundary` fallbacks rendering recovery controls (`Retry`) instead of allowing uncaught leaf errors to unmount the root `AppLayout` shell (`docs/PERFORMANCE_DIAGNOSIS.md`).

On interactive controls, `App.jsx` coordinates route protection via `AuthContext`, persistent theme state via `ThemeContext` (persisting light/dark selection without FOUC flash), and toast notifications via `ToastContext` (suppressing transient network noise cleanly during cold start or rapid account switches). Client-side timestamps inside `mobilityAnalytics.js` compute normalized Shannon entropy and predictability bounds purely in-browser across up to `1,000` loaded history records without adding server load, while clicking any heatmap cell in `/insights` deep-links directly to `/predict?simDay=...&simHour=...` so users immediately test how weekday versus weekend temporal shifts alter v3.0 destination probabilities.

### Key takeaways

- Lazy chunk splitting shrinks initial entry JS to **`92.68 kB`** (`27.47 kB` gzip) `[measured by us]`, while deferring WebGL and Recharts bundles until route navigation.
- Explicit `WEBGL_lose_context` disposal paired with `<AnimatePresence mode="wait">` prevents GPU context leaks when switching repeatedly between `/predict` and `/map`.
- Dynamic camera anchors (`NYC-3D` vs `TKY-3D`) update map center and HUD telemetry automatically upon user switching `[measured by us]`.

### What could go wrong

- **Exceeding parallel WebSocket tabs:** Opening five separate browser tabs logged in as the *same* `user_id` triggers server-side stale-socket replacement inside `ws.py` (`1` active socket per user), surfacing reconnect notices cleanly in inactive tabs.
- **Disabled hardware WebGL in headless VMs:** Without Chromium GPU/SwiftShader flags in restricted environments, `SpatialMap3D` falls back gracefully to its built-in 2D `ErrorBoundary` fallback rather than crashing the Prediction Studio shell.

### Evidence

- Frontend unit tests (`5 passed`): `docs/evidence/vitest.txt` (`npx vitest run`) `[measured by us]`.
- Vite build chunk output (`index 92.68 kB`): `docs/evidence/frontend_build.txt` `[measured by us]`.
- Chrome Playwright verification (`NYC_10` & `TKY_1`, `0` console/page errors): `docs/evidence/phase0_playwright.txt` `[measured by us]`.
