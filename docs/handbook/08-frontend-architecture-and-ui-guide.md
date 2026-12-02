---
id: frontend-architecture
title: Frontend Architecture, Pages & 3D Map Engine
sidebar_position: 8
---

# 08 — Frontend Architecture, Pages & 3D Map Engine

## Application Shell, Contexts & Routing

[frontend/src/App.jsx](../../frontend/src/App.jsx) wraps the React 18 SPA in four context providers and routes pages using `lazyRetry` code splitting:
- **Contexts (`frontend/src/context/`):**
  - `ThemeProvider` ([ThemeContext.jsx](../../frontend/src/context/ThemeContext.jsx)) — Light/Dark mode persisted in `localStorage`.
  - `ToastProvider` ([ToastContext.jsx](../../frontend/src/context/ToastContext.jsx)) — Global toast notification queue.
  - `AuthProvider` ([AuthContext.jsx](../../frontend/src/context/AuthContext.jsx)) — User profile, consent flags, demo personas, login/register/logout, and session hydration via `GET /auth/me`.
  - `WebSocketProvider` ([WebSocketContext.jsx](../../frontend/src/context/WebSocketContext.jsx)) — Single persistent WebSocket per user with exponential backoff reconnect and simulated walk support.
- **API Client & Wiretap (`frontend/src/services/`):**
  - `ApiClient` ([api.js](../../frontend/src/services/api.js)) wraps `fetch` with in-flight request counting, `AbortController` support, GET response caching with mutation invalidation, and automatic recording into `wiretapBus` ([wiretap.js](../../frontend/src/services/wiretap.js)).

## Pages & Core Components

| Route | Page Component | Key Features & Child Widgets |
| :--- | :--- | :--- |
| `/login` | [LoginPage.jsx](../../frontend/src/pages/LoginPage.jsx) | Email/password form, demo persona quick-login, `GeoCanvasBackdrop` |
| `/register` | [RegisterPage.jsx](../../frontend/src/pages/RegisterPage.jsx) | Account signup form with validation |
| `/map` | [HistoryMapPage.jsx](../../frontend/src/pages/HistoryMapPage.jsx) | 3D `TripsLayer` trajectory replay, `HistoryFilterBar`, `ManualCheckinModal`, `PlaceSearchInput`, `NearbyRadarCard`, `LiveLocationPanel` |
| `/insights` | [InsightsPage.jsx](../../frontend/src/pages/InsightsPage.jsx) | Client-side `analyzeMobilityData` ([mobilityAnalytics.js](../../frontend/src/utils/mobilityAnalytics.js)): `MobilityDnaProfile`, `CircadianHeatmap` (links to `/predict`), `TransitionFlowGraph` |
| `/predict` | [PredictionPage.jsx](../../frontend/src/pages/PredictionPage.jsx) | `PredictControls`, `PredictionMap` (H3 towers + flight arcs), `WhatIfTimeSimulator`, Click-to-Teleport, `ModelDuelPanel`, `ExplanationPanel`, `FeedbackWidget`, `FeatureInspectorDrawer` |
| `/dashboard` | [DashboardPage.jsx](../../frontend/src/pages/DashboardPage.jsx) | `KpiCards`, `LiveArchitectureTopology`, `ModelComparisonCharts`, `AbTestingPanel`, `TelemetryPanel`, `ModelOpsPanel`, `DriftErrorPanel`, JSON snapshot export |
| `/privacy` | [PrivacyConsentPage.jsx](../../frontend/src/pages/PrivacyConsentPage.jsx) | Consent toggles (`role="switch"`), footprint stats, anonymization preview, sanitized CSV export, Right-to-be-Forgotten modal |

## 3D MapLibre + Deck.gl Engine

- [SpatialMap3D.jsx](../../frontend/src/components/map3d/SpatialMap3D.jsx) mounts MapLibre GL with Deck.gl `MapboxOverlay`, explicitly calling `overlayRef.current.finalize()` on unmount to prevent WebGL context leaks.
- [deckLayers.js](../../frontend/src/components/map3d/deckLayers.js) provides reusable layer factories: `createH3ExtrusionLayer`, `createPredictionArcLayer`, `createOriginBeaconLayer`, `createRankedTargetLayer`, `createTrajectoryPathLayer`, `createTripsCommuteLayer`, `createSpatialRadarLayers`, and `createLiveStreamLayers`.
- [mapStyles.js](../../frontend/src/components/map3d/mapStyles.js) resolves OpenFreeMap vector styles (`liberty`, `dark`, `positron`) and CartoDB raster fallbacks.

## Known Frontend Bugs & Tech Debt

- `CommandPalette.jsx:59` passes positional arguments `(query.trim(), 6)` to `api.searchPlaces({ q, category, limit })` ([#12](https://github.com/AVISHJAIN9/next-location-prediction/issues/12)).
- `HistoryMapPage.jsx` holds `filters.weekday` in state without forwarding `weekday` or `order` through `api.getHistory` ([#13](https://github.com/AVISHJAIN9/next-location-prediction/issues/13)).
- `LiveArchitectureTopology.jsx` and `ModelDuelPanel.jsx` / `PresentationTour.jsx` contain stale `v1.0 vs v2.0` / `LightGBM` metadata ([#20](https://github.com/AVISHJAIN9/next-location-prediction/issues/20), [#27](https://github.com/AVISHJAIN9/next-location-prediction/issues/27)).
- `PrivacyConsentPage.jsx:620-664` displays static sample JSON in the Raw vs. Sanitized preview ([#21](https://github.com/AVISHJAIN9/next-location-prediction/issues/21)).

Next: [09 — Security, Privacy & DPDP Compliance](09-security-privacy-and-compliance.md)
