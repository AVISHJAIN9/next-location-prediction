---
id: security-privacy
title: Security, Privacy & DPDP Compliance
sidebar_position: 9
---

# 09 — Security, Privacy & DPDP Compliance

## Authentication & Credential Storage ([security.py](../../backend/app/core/security.py))

- **Bcrypt Hashing:** `hash_password` and `verify_password` use `bcrypt` (`4` rounds when `APP_ENV=dev`, `12` rounds otherwise, configurable via `BCRYPT_ROUNDS`).
- **Keyed Verification Cache:** To keep login latency low without holding plaintext credentials in memory, `_verified_auth_cache` (300s `TTLCache`, maxsize=128) keys entries by an `HMAC-SHA256` digest computed using an ephemeral per-process 32-byte random key (`_AUTH_CACHE_KEY`).
- **HS256 Session Management:** `create_access_token` and `decode_access_token` sign and validate HS256 JWTs (`ACCESS_TOKEN_EXPIRE_MINUTES=10080`), exposed via FastAPI dependencies `get_current_user` and `get_optional_current_user`.

## DPDP Act & Privacy Controls ([privacy.py](../../backend/app/api/routes/privacy.py), [checkins.py](../../backend/app/api/routes/checkins.py))

1. **Opt-In Consent Gate:** Newly registered users receive `PrivacyConsent(location_tracking_allowed=False, analytics_allowed=False)`. `POST /checkin` returns HTTP `403` whenever `location_tracking_allowed` is false.
2. **Consent Management:** Authenticated users read and update consent via `GET /privacy/consent` and `PUT /privacy/consent`.
3. **Pseudonymized CSV Export:** `GET /history/{user_id}/export?anonymize=true` hashes `user_id` with SHA-256 and truncates `lat`/`lon` to 3 decimal places (~110 m).
4. **Right to be Forgotten:** `DELETE /privacy/my-data` deletes the authenticated user's `check_ins`, `sessions`, `feedback`, `predictions_log`, and user-scoped `feature_store` rows, resets consent flags, and optionally deletes non-demo `User` accounts (`delete_account=true`).

## Security Audit Findings & Milestone M1 Hardening Plan

Our repository audit ([FEATURES_INVENTORY.md](../../FEATURES_INVENTORY.md)) identified critical access-control gaps that are tracked for remediation in **Milestone M1** ([#65](https://github.com/AVISHJAIN9/next-location-prediction/issues/65)):
- **Unprotected Endpoints:** Prediction, batch, feedback, history, CSV export, WebSocket, and admin/system routes currently lack authentication/ownership or admin-role enforcement — tracked in [#1](https://github.com/AVISHJAIN9/next-location-prediction/issues/1), [#2](https://github.com/AVISHJAIN9/next-location-prediction/issues/2), [#3](https://github.com/AVISHJAIN9/next-location-prediction/issues/3), [#4](https://github.com/AVISHJAIN9/next-location-prediction/issues/4), and [#11](https://github.com/AVISHJAIN9/next-location-prediction/issues/11).
- **Default Configuration Fallbacks:** `config.py` and `checkins.py` contain local-dev default fallback strings that must fail fast outside `dev` environments — tracked in [#5](https://github.com/AVISHJAIN9/next-location-prediction/issues/5).
- **Rate-Limit Prefix Normalization & CORS Hardening:** Prefixed auth routes (`/api/auth/*`, `/api/v1/auth/*`) and wildcard CORS headers/methods are tracked in [#6](https://github.com/AVISHJAIN9/next-location-prediction/issues/6) and [#8](https://github.com/AVISHJAIN9/next-location-prediction/issues/8).
- **Session Storage & Demo Gating:** `HttpOnly` cookie migration + CSRF and `DEMO_MODE` gating are tracked in [#7](https://github.com/AVISHJAIN9/next-location-prediction/issues/7) and [#9](https://github.com/AVISHJAIN9/next-location-prediction/issues/9).

Next: [10 — Testing, Verification & Audits](10-testing-verification-and-audits.md)
