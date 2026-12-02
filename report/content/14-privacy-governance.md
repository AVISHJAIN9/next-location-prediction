# Section 14: Data Privacy, DPDP Compliance & Local Governance

> **In one sentence:** NextLoc models Digital Personal Data Protection (DPDP) compliance locally on `/privacy` via granular consent switches (`PUT /privacy/consent`), coordinate-stripped CSV export (`GET /history/{id}/export?anonymize=true`), and cascade deletion (`DELETE /privacy/my-data`).

## 14.1 Local-Only Privacy Architecture & Threat Boundary

Urban trajectory traces encode sensitive daily life habits (`Home (private)` predicts at **77.46% Acc@1** `[measured by us]`, revealing sleeping coordinates even without explicit home tags). Because NextLoc operates exclusively over `127.0.0.1`, raw coordinates and sequence vectors never traverse third-party analytics endpoints, cloud model APIs, or telemetry aggregators.

To translate legal data-minimization obligations into inspectable code paths (`backend/app/api/routes/privacy.py` and `PrivacyConsentPage.jsx`), NextLoc isolates governance under four enforceable controls:

| Privacy Mechanism | Endpoint & UI Trigger | Technical Behavior in SQLite & Export | Verification / Safeguard |
| :--- | :--- | :--- | :--- |
| **Granular Opt-In Toggles** | `GET / PUT /privacy/consent` (`Location Tracking`, `Background Collection`, `Analytics Sharing`) | Writes explicit boolean audit flags + `updated_at` UTC timestamps to `user_consents` | Toggling Location Tracking off gates browser foreground capture immediately |
| **Coordinate-Stripped Anonymized CSV** | `GET /history/{user_id}/export?anonymize=true` (`Sanitized CSV` button) | Replaces `user_id` with SHA-truncated token and rounds/masks sensitive spatial precision (`lat`/`lon` coarsened to 2 decimals / ~1.1 km) | Exported CSV contains zero plaintext identifiers or exact home addresses |
| **Full JSON Data Portability** | `GET /privacy/export` (`Full JSON Archive` button) | Bundles user profile, consent audit, check-in timestamps, and prediction logs into downloadable JSON | Strictly scoped by JWT `current_user.id == target_user.id` check |
| **Right-to-be-Forgotten Cascade Purge** | `DELETE /privacy/my-data` (`Purge Footprint` modal + confirmation) | Executes transactional cascade delete across `feedback`, `predictions`, `sessions`, `check_ins`, and user-specific consent records | Requires explicit confirmation dialog; clears active JWT session cleanly |

![DPDP Privacy Consent & Data Lifecycle Architecture](fig:diag-privacy-flow)

## 14.2 Authorization Boundaries & Security Hygiene

Every sensitive data endpoint enforces strict ownership checks in `backend/app/core/security.py`:

- **Token Scoping & Expiry:** JWT tokens sign with server HS256 secrets (`7-day` TTL) and bind strictly to database `users.id`. Demo quick-switch buttons in development (`DemoUserSwitcher`) operate through explicit authenticated `/auth/login` exchanges rather than insecure query-parameter impersonation.
- **No Sensitive Outputs in Artifacts or Logs:** Public report markdown, API audit logs, and screenshots omit database password hashes, JWT signing secrets, and plaintext account strings; anonymized CSV exports redact user identity before hitting disk.
- **Re-identification Caveat:** Simply deleting `name` and coarsening coordinates to `~1 km` hides exact street numbers, yet dense commuter trajectories (`Train Station` pairs) remain partially distinguishable if combined with external side knowledge—a classic mobility privacy limitation documented openly in Section 20.

## 14.3 Consent Lifecycle State Machine & Verification Audits

When a new account registers via `POST /auth/register` or logs in on an existing session, `PrivacyConsentPage.jsx` hydrates consent state from `GET /privacy/consent` (`location_tracking`, `background_collection`, `analytics_sharing`) alongside clear plain-language explanations of how each switch alters runtime behavior inside NextLoc. Updating preferences through `Commit Consent Policy` dispatches `PUT /privacy/consent`, appends updated UTC timestamps in SQLite `user_consents`, and refreshes `AuthContext` immediately across open navigation panels so background WebSocket location telemetry obeys the updated permission flag without forcing a browser reload.

Export routines enforce strict separation between raw debugging dumps and shareable academic artifacts: calling `GET /history/{user_id}/export?anonymize=true` strips plaintext names/emails, replaces user IDs with hashed handles, and truncates latitude/longitude precision before streaming downloadable CSV text. Meanwhile, running `DELETE /privacy/my-data` inside `Purge Footprint` wraps relational cleanup across `feedback`, `predictions`, `sessions`, `check_ins`, and `user_consents` inside a single atomic SQLite commit, guaranteeing zero orphaned foreign records if any step fails. Automated backend tests inside `backend/tests/` assert both anonymized field redaction and clean cascade removal under isolated test sessions (`46 passed` `[measured by us]`).

## 14.4 Ethical Risks, Two-City Bias & Intended Scope

Deploying human movement predictors outside tightly bounded academic labs introduces concrete ethical considerations that shape NextLoc's explicit disclaimers. First, geographic sampling bias: Foursquare `TSMC2014` represents smartphone check-ins opted into publicly across Manhattan and central Tokyo during 2012–2013 (`2,682` users), skewing toward young metro commuters and offering zero statistical validity for non-participating demographics or rural mobility. Second, home inference sensitivity: achieving `77.46% Acc@1` on `Home (private)` tags proves even unlabelled venue graphs leak nocturnal sleep hubs `[measured by us]`. Third, intended vs prohibited application: NextLoc is designed cleanly as an explainable, local-first academic decision-support prototype and explicitly rejects silent background ad targeting, automated law-enforcement scoring, or undisclosed surveillance. Every UI route keeps user opt-in switches (`PUT /privacy/consent`) one click away inside the navigation bar.

### Key takeaways

- Zero external network egress guarantees complete custody of coordinate traces on localhost (`data/nextloc.db`).
- Four concrete DPDP controls—consent persistence, anonymized CSV export, full JSON archive, and cascade erasure—map 1:1 from UI buttons to tested FastAPI SQL transactions.
- Even on public Foursquare data, `Home (private)` predictability (`77.46% Acc@1` `[measured by us]`) proves why coordinate masking and local erasure belong in the core architecture.

### What could go wrong

- **Purging a core benchmark account during live demo:** Clicking `Purge Footprint` while signed in as a curated account permanently erases that user's `check_ins` inside `data/nextloc.db`, altering aggregate database row counts until restored via `scripts/db_backup.py`. Presenters should showcase `DELETE /privacy/my-data` only on a newly registered throwaway user or point clearly to the confirmation modal without confirming deletion on `NYC_10`.
- **Browser `localStorage` persistence on shared laptops:** JWT tokens persist in `localStorage` across page reloads until logout (`Sign Out`) or purge; private lab setups should sign out cleanly at session end.

### Evidence

- Privacy API routes & Pydantic schemas: `backend/app/api/routes/privacy.py` and `backend/app/models/privacy.py`.
- Frontend privacy vault page & modal safeguards: `frontend/src/pages/PrivacyConsentPage.jsx` (`Sanitized CSV`, `Commit Consent Policy`, `Purge Footprint`).
- Automated consent/purge verification: covered under `backend/tests/` (`46 passed` in `docs/evidence/pytest_full.txt` `[measured by us]`).
