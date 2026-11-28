# Security & Privacy Policy Specification

## 1. Local Authentication & Cryptographic Policies

### 1.1 Password Hashing via bcrypt
- Passwords are encrypted exclusively using **bcrypt** with a minimum salt rounds / cost factor of **12** (`bcrypt.gensalt(rounds=12)`).
- Plaintext passwords are never persisted to disk, logged in console outputs, or exposed in exceptions.
- To prevent version incompatibilities between `passlib` and newer wheels, `bcrypt==4.0.1` is strictly pinned.

### 1.2 Local JSON Web Token (JWT) Specifications
- Authentication tokens use the `HS256` (HMAC with SHA-256) signature algorithm.
- Standard token payload contains:
  - `sub`: User ID (UUID string)
  - `email`: User email
  - `exp`: Expiration epoch timestamp (Default: 7 days / 10,080 minutes for local developer convenience)
  - `iat`: Issued-at epoch timestamp
- Tokens are exchanged via HTTP `Authorization: Bearer <token>` headers or secure local browser storage.

---

## 2. CORS Allowlist & Network Boundaries

### 2.1 Strict Local Origin Allowlist
Cross-Origin Resource Sharing (CORS) is configured to permit **only** the local frontend client:
- Allowed Origins:
  - `http://localhost:5173`
  - `http://127.0.0.1:5173`
- Allowed Methods: `GET`, `POST`, `PUT`, `DELETE`, `OPTIONS`
- Allowed Headers: `Content-Type`, `Authorization`, `X-Request-ID`
- Credentials Flag: `allow_credentials=True`
- Wildcards (`*`) for origin access are strictly disallowed.

---

## 3. Configuration & Secrets Management

- **Zero Hardcoded Secrets**: Secrets, keys, and connection strings are managed exclusively through environment variables.
- `.env.example` provides safe, documented, localhost-compatible defaults:
  - `SQLITE_URL=sqlite:///./next_location.db`
  - `JWT_SECRET_KEY=local-dev-jwt-secret-key-32-chars-min-change-me!`
- `.gitignore` explicitly prevents `.env`, `*.db`, `*.sqlite`, and `.venv` from ever being committed to Git version control.

---

## 4. Privacy Governance: DPDP & GDPR Compliance

Location coordinates constitute highly sensitive Personal Identifiable Information (PII). The platform implements privacy-by-design standards inspired by India's Digital Personal Data Protection (DPDP) Act and the EU General Data Protection Regulation (GDPR).

### 4.1 Explicit Double Consent Gate
Before any user coordinates are stored in `check_ins` or evaluated by `FeatureBuilder`:
1. The user must actively consent via `POST /api/v1/privacy/consent`.
2. The consent status is stored in `privacy_consents`.
3. If consent is revoked or absent, the API rejects check-in recording with HTTP 403 Forbidden and anonymizes prediction requests.

```mermaid
flowchart TD
    Request["Incoming Location Request"] --> CheckConsent{"Privacy Consent Valid?"}
    CheckConsent -->|Yes: Full Consent| Record["Persist Check-In & Compute 37 Features"]
    CheckConsent -->|No Consent| Block["Reject Location Storage (HTTP 403)"]
    CheckConsent -->|Anonymize Flag Active| Jitter["Apply 3-Decimal Spatial Jitter (~110m)\n& Anonymize User Hash"]
    Jitter --> InferenceOnly["Inference-Only Mode (No Storage)"]
```

### 4.2 Spatial Jitter & Coordinate Rounding
When `anonymize_history` is toggled or when public exports are generated:
- Coordinates are truncated or rounded to **3 decimal places** ($\sim 110\text{ m}$ precision at the equator).
- User IDs are mapped to a irreversible SHA-256 HMAC pseudonym: `HMAC_SHA256(user_id, salt)`.
- Temporal timestamps are bucketed into 15-minute intervals to eliminate precise micro-movement tracking.

### 4.3 Right-to-be-Forgotten Deletion Flow
Users retain the absolute right to demand complete erasure of their mobility history:
- Endpoint: `DELETE /api/v1/privacy/my-data`
- Purge Cascade:
  1. Delete all records in `check_ins` matching `user_id`.
  2. Delete computed trajectories in `sessions`.
  3. Delete inference logs in `predictions_log`.
  4. Delete historical user feedback in `feedback`.
  5. Delete profile snapshots in `feature_store`.
  6. Reset `privacy_consents`.
- Deletion operations execute inside an atomic SQLite transaction.

---

## 5. Local Backup & Retention Policy

- **Database Maintenance**: A lightweight maintenance script runs SQLite `VACUUM;` to reclaim unused disk space and optimize page size.
- **Local Backup**: Automated SQLite online backup via `sqlite3.backup()` to `scripts/backups/next_location_backup.db` before migrations.
- **Log Retention**: Prediction logs older than 90 days can be pruned using the maintenance script `scripts/prune_logs.py`.
