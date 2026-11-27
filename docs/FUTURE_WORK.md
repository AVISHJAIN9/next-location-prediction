# Descoped Items & Future Work

Per project requirements and constraints (2 users, demo-focused, lean deployment), the following items are deliberately **descoped** from the initial build and documented here for potential future iterations:

---

### 1. Automated Testing Suite
- **Descoped**: Unit tests, integration tests, end-to-end tests (Pytest, Jest, Playwright, Cypress).
- **Reason**: Rapid prototyping phase; manual verification workflows defined in each prompt.
- **Future Scope**: Add pytest for API route validation and Vitest for React component testing.

### 2. Load & Stress Testing
- **Descoped**: Locust, k6, Apache Bench stress suites.
- **Reason**: Target audience is strictly 2 concurrent users.
- **Future Scope**: Add k6 load scripts for testing Supabase pooler connection throughput under 100+ concurrent requests.

### 3. Distributed In-Memory Caching (Redis / Memcached)
- **Descoped**: Upstash Redis or local Redis instance.
- **Reason**: In-memory Python `functools.lru_cache` and TanStack Query client caching suffice for 2 users without external infrastructure costs.
- **Future Scope**: Introduce Redis cache for Open-Meteo weather API responses and precomputed feature vectors.

### 4. Metrics & Monitoring Infrastructure
- **Descoped**: Prometheus, Grafana, Datadog, Sentry error monitoring.
- **Reason**: Vercel Built-in Analytics, Function Logs, and Supabase dashboards provide adequate visibility.
- **Future Scope**: Configure Sentry SDK for client and server exception alerts.

### 5. Real-Time Streaming & Live Location Tracking
- **Descoped**: WebSockets, Server-Sent Events (SSE), background GPS polling, geofence triggers.
- **Reason**: Check-ins are submitted on demand via UI or CSV batch import.
- **Future Scope**: Add WebSockets for live multi-user map updates and automatic location check-ins.

### 6. A/B Testing & Dynamic Experimentation
- **Descoped**: Statistical A/B testing framework or feature flagging (LaunchDarkly/PostHog).
- **Reason**: Model switching is explicitly user-controlled via model selector dropdown (`POST /api/models/active` or `predict(model=...)`).
- **Future Scope**: Add split-traffic experiments between XGBoost and GRU models.

### 7. Asynchronous Batch Prediction Pipeline
- **Descoped**: Celery, Celery Beat, BullMQ, AWS SQS workers.
- **Reason**: All predictions are generated synchronously on-demand in < 300 ms.
- **Future Scope**: Scheduled batch generation for daily next-day itinerary predictions.

### 8. Automated Retraining Pipelines & MLOps
- **Descoped**: Kubeflow, Airflow, MLflow automated retraining triggers.
- **Reason**: Models are trained manually by the ML engineer on Kaggle and delivered as a versioned model bundle.
- **Future Scope**: GitHub Actions workflow to pull Kaggle model artifacts upon dataset updates.

### 9. Infrastructure Clustering & Sharding
- **Descoped**: Kubernetes (K8s), Docker Swarm, database sharding, read replicas.
- **Reason**: Vercel Serverless auto-scaling and Supabase Managed Postgres provide sufficient compute and storage for gigabyte-scale datasets.
- **Future Scope**: Multi-region database replication if expanding to global user base.

### 10. Multi-Tenant User Management & Public Sign-Up
- **Descoped**: Self-service registration, email verification, social OAuth (Google/GitHub), password reset flows.
- **Reason**: Private team app with single shared application password and two pre-seeded profiles.
- **Future Scope**: Supabase Auth or Auth0 integration with role-based access control.
