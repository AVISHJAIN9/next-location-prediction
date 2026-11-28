# API Contract & Schema Specification

All backend endpoints are served from the FastAPI server (`http://localhost:8000`).
Standard API routes are mounted under `/api/v1` and system routes under root `/`.

---

## 1. Authentication Endpoints

### 1.1 Register User
- **Method**: `POST`
- **Path**: `/api/v1/auth/register`
- **Description**: Creates a new user profile with bcrypt-hashed credentials.
- **Request Body**:
```json
{
  "email": "user@example.com",
  "password": "StrongPassword123!",
  "full_name": "Avish Jain",
  "home_lat": 35.6895,
  "home_lon": 139.6917
}
```
- **Response** (`201 Created`):
```json
{
  "id": "usr_9b1deb4d3b7d4e11",
  "email": "user@example.com",
  "full_name": "Avish Jain",
  "is_active": true,
  "created_at": "2026-11-27T17:50:00Z"
}
```

### 1.2 Login & Token Generation
- **Method**: `POST`
- **Path**: `/api/v1/auth/login`
- **Description**: Authenticates user credentials and returns a signed JWT access token.
- **Request Body** (`application/x-www-form-urlencoded` or JSON):
```json
{
  "username": "user@example.com",
  "password": "StrongPassword123!"
}
```
- **Response** (`200 OK`):
```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "token_type": "bearer",
  "expires_in_seconds": 604800
}
```

### 1.3 Current User Info
- **Method**: `GET`
- **Path**: `/api/v1/auth/me`
- **Headers**: `Authorization: Bearer <token>`
- **Response** (`200 OK`):
```json
{
  "id": "usr_9b1deb4d3b7d4e11",
  "email": "user@example.com",
  "full_name": "Avish Jain",
  "is_active": true,
  "is_superuser": false,
  "home_lat": 35.6895,
  "home_lon": 139.6917,
  "created_at": "2026-11-27T17:50:00Z"
}
```

### 1.4 Demo Users Switcher
- **Method**: `GET`
- **Path**: `/api/v1/auth/demo-users`
- **Description**: Returns seeded demo user personas for one-click local profile switching.
- **Response** (`200 OK`):
```json
{
  "demo_users": [
    {
      "id": "usr_demo_nyc_commuter",
      "email": "commuter_nyc@demo.local",
      "full_name": "NYC Commuter (Frequent Subway)",
      "total_checkins": 842,
      "primary_city": "New York"
    },
    {
      "id": "usr_demo_tokyo_shopper",
      "email": "shopper_tokyo@demo.local",
      "full_name": "Tokyo Explorer (Shibuya/Shinjuku)",
      "total_checkins": 1120,
      "primary_city": "Tokyo"
    }
  ]
}
```

---

## 2. Privacy & Data Governance Endpoints

### 2.1 Get or Set Privacy Consent
- **Method**: `GET` / `POST`
- **Path**: `/api/v1/privacy/consent`
- **Headers**: `Authorization: Bearer <token>`
- **POST Request Body**:
```json
{
  "consent_location_tracking": true,
  "consent_prediction_personalization": true,
  "anonymize_history": false
}
```
- **Response** (`200 OK`):
```json
{
  "user_id": "usr_9b1deb4d3b7d4e11",
  "consent_location_tracking": true,
  "consent_prediction_personalization": true,
  "anonymize_history": false,
  "updated_at": "2026-11-27T17:52:00Z"
}
```

### 2.2 My Data / Right-to-be-Forgotten
- **Method**: `GET` (Audit inspection) / `DELETE` (Erasure)
- **Path**: `/api/v1/privacy/my-data`
- **Headers**: `Authorization: Bearer <token>`
- **DELETE Response** (`200 OK`):
```json
{
  "status": "purged",
  "user_id": "usr_9b1deb4d3b7d4e11",
  "records_deleted": {
    "check_ins": 128,
    "sessions": 14,
    "predictions_log": 45,
    "feedback": 12,
    "feature_store": 1
  },
  "timestamp": "2026-11-27T17:55:00Z"
}
```

---

## 3. Mobility Data & Places Endpoints

### 3.1 Record Check-In
- **Method**: `POST`
- **Path**: `/api/v1/checkin`
- **Headers**: `Authorization: Bearer <token>`
- **Request Body**:
```json
{
  "place_id": "plc_central_park",
  "latitude": 40.785091,
  "longitude": -73.968285,
  "timestamp": "2026-11-27T17:45:00Z",
  "source": "manual_ui"
}
```
- **Response** (`201 Created`):
```json
{
  "id": "chk_c4a30dbf882f",
  "user_id": "usr_9b1deb4d3b7d4e11",
  "place_id": "plc_central_park",
  "place_name": "Central Park",
  "h3_res8": "882a100d2bffff",
  "timestamp": "2026-11-27T17:45:00Z",
  "created_at": "2026-11-27T17:45:01Z"
}
```

### 3.2 User Check-In History
- **Method**: `GET`
- **Path**: `/api/v1/history/{user_id}`
- **Query Parameters**:
  - `limit` (default: 50, max: 500)
  - `from_time` (optional ISO datetime)
  - `to_time` (optional ISO datetime)
  - `category` (optional string)
- **Response** (`200 OK`):
```json
{
  "user_id": "usr_9b1deb4d3b7d4e11",
  "total_records": 128,
  "checkins": [
    {
      "id": "chk_c4a30dbf882f",
      "place_id": "plc_central_park",
      "place_name": "Central Park",
      "category": "Park",
      "latitude": 40.785091,
      "longitude": -73.968285,
      "h3_res8": "882a100d2bffff",
      "timestamp": "2026-11-27T17:45:00Z"
    }
  ]
}
```

### 3.3 Export History (CSV / JSON)
- **Method**: `GET`
- **Path**: `/api/v1/history/{user_id}/export`
- **Query Parameters**: `format=csv` or `format=json`
- **Response**: `text/csv` stream with headers `Content-Disposition: attachment; filename="history.csv"`.

### 3.4 Places Spatial & Keyword Search
- **Method**: `GET`
- **Path**: `/api/v1/places/search`
- **Query Parameters**:
  - `q` (e.g. "Coffee")
  - `latitude` (e.g. 40.7580)
  - `longitude` (e.g. -73.9855)
  - `radius_meters` (default: 2000)
  - `limit` (default: 20)
- **Response** (`200 OK`):
```json
{
  "places": [
    {
      "id": "plc_blue_bottle",
      "name": "Blue Bottle Coffee",
      "category": "Coffee Shop",
      "latitude": 40.7585,
      "longitude": -73.9820,
      "h3_res8": "882a100d29fffff",
      "distance_meters": 312.4
    }
  ]
}
```

---

## 4. Prediction & Intelligence Endpoints

### 4.1 Real-Time Next Location Prediction
- **Method**: `POST`
- **Path**: `/api/v1/predict`
- **Headers**: `Authorization: Bearer <token>`
- **Request Body**:
```json
{
  "user_id": "usr_9b1deb4d3b7d4e11",
  "current_place_id": "plc_blue_bottle",
  "current_latitude": 40.7585,
  "current_longitude": -73.9820,
  "timestamp": "2026-11-27T18:00:00Z",
  "top_k": 5,
  "model_override": null
}
```
- **Response** (`200 OK`):
```json
{
  "prediction_id": "prd_6fae1e87c024",
  "model_name": "markov_baseline",
  "model_version": "1.0.0",
  "latency_ms": 34.2,
  "budget_exceeded": false,
  "context": {
    "hour_of_day": 18,
    "day_of_week": 4,
    "is_weekend": false,
    "poi_density": 14
  },
  "predictions": [
    {
      "rank": 1,
      "place_id": "plc_grand_central",
      "place_name": "Grand Central Terminal",
      "category": "Transit Station",
      "latitude": 40.7527,
      "longitude": -73.9772,
      "h3_res8": "882a100d21fffff",
      "probability": 0.482,
      "distance_km": 0.78
    },
    {
      "rank": 2,
      "place_id": "plc_bryant_park",
      "place_name": "Bryant Park",
      "category": "Park",
      "latitude": 40.7536,
      "longitude": -73.9832,
      "h3_res8": "882a100d27fffff",
      "probability": 0.265,
      "distance_km": 0.55
    }
  ]
}
```

### 4.2 Batch Offline Prediction
- **Method**: `POST`
- **Path**: `/api/v1/predict/batch`
- **Description**: Evaluates an array of historical steps for batch validation.
- **Request Body**:
```json
{
  "queries": [
    { "user_id": "usr_1", "current_place_id": "plc_1", "timestamp": "2026-11-27T10:00:00Z", "top_k": 3 },
    { "user_id": "usr_2", "current_place_id": "plc_2", "timestamp": "2026-11-27T11:00:00Z", "top_k": 3 }
  ]
}
```

### 4.3 Submit Prediction Feedback
- **Method**: `POST`
- **Path**: `/api/v1/feedback`
- **Request Body**:
```json
{
  "prediction_id": "prd_6fae1e87c024",
  "user_id": "usr_9b1deb4d3b7d4e11",
  "is_correct": true,
  "actual_place_id": "plc_grand_central",
  "comments": "Accurate recommendation during evening commute."
}
```
- **Response** (`201 Created`):
```json
{
  "id": "fdb_88bb2c1a01ef",
  "status": "feedback_recorded"
}
```

### 4.4 Model Comparison Metrics
- **Method**: `GET`
- **Path**: `/api/v1/metrics`
- **Response** (`200 OK`):
```json
{
  "evaluation_date": "2026-11-27T12:00:00Z",
  "models": [
    {
      "model_name": "markov_baseline",
      "version": "1.0.0",
      "acc_at_1": 0.284,
      "acc_at_5": 0.542,
      "acc_at_10": 0.681,
      "mrr": 0.395
    },
    {
      "model_name": "xgb_candidate_ranker",
      "version": "1.0.0",
      "acc_at_1": 0.391,
      "acc_at_5": 0.698,
      "acc_at_10": 0.812,
      "mrr": 0.518
    }
  ]
}
```

### 4.5 Admin Model Version & Retrain Trigger
- **Method**: `GET` / `POST` `/api/v1/admin/model-version`
- **Method**: `POST` `/api/v1/admin/retrain-trigger`
- **Description**: Admin management endpoints to inspect active model metadata or trigger local transition matrix rebuilds.

---

## 5. System & Telemetry Endpoints

### 5.1 System Health
- **Method**: `GET`
- **Path**: `/health` (and `/api/v1/health`)
- **Response** (`200 OK`):
```json
{
  "status": "healthy",
  "version": "1.0.0",
  "uptime_seconds": 182.45,
  "db_status": "sqlite_ready"
}
```

### 5.2 System Telemetry
- **Method**: `GET`
- **Path**: `/api/v1/system/telemetry`
- **Response** (`200 OK`):
```json
{
  "total_requests": 1420,
  "average_latency_ms": 28.6,
  "budget_breaches": 0,
  "rate_limit_rejections": 0,
  "cache_hit_ratio": 0.42
}
```

---

## 6. Real-Time WebSocket Endpoint

### 6.1 Live User Location Stream
- **Path**: `/ws/location/{user_id}`
- **Protocol**: `WebSocket (ws://localhost:8000/ws/location/{user_id})`
- **Client Message Format**:
```json
{
  "type": "LOCATION_UPDATE",
  "latitude": 40.7580,
  "longitude": -73.9855,
  "accuracy_meters": 10.5,
  "timestamp": "2026-11-27T18:05:00Z"
}
```
- **Server Push Response**:
```json
{
  "type": "NEXT_LOCATION_SUGGESTION",
  "current_h3": "882a100d29fffff",
  "predictions": [
    {
      "rank": 1,
      "place_id": "plc_blue_bottle",
      "place_name": "Blue Bottle Coffee",
      "probability": 0.52
    }
  ]
}
```
