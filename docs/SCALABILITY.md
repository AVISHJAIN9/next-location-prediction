# Scalability & Future Migration Path

## 1. Overview & Current Localhost Architecture

The application is purposefully designed to run completely on `localhost` without external services:
- **Persistence**: Local embedded SQLite database file (`next_location.db`).
- **Caching & Throttling**: In-memory Python `cachetools.TTLCache` and sliding-window dictionaries.
- **Model Execution**: In-process synchronous Python / ONNX runtime evaluation.

While this architecture guarantees zero setup friction and sub-millisecond local execution, this document specifies the exact, structured migration path if the application is scaled to production serving millions of check-ins.

---

## 2. Migration Architecture Diagram

```mermaid
flowchart TD
    subgraph Edge["Global CDN & Edge Tier"]
        Cloudflare["Cloudflare / CDN Edge Routing\n(DDoS, TLS 1.3, Static Vite Assets)"]
        ALB["Application Load Balancer / Ingress"]
    end

    subgraph ServiceMesh["Containerized FastAPI Cluster"]
        Node1["FastAPI Worker 1"]
        Node2["FastAPI Worker 2"]
        NodeN["FastAPI Worker N"]
    end

    subgraph CacheTier["Distributed Caching & Spatial Routing"]
        RedisCluster[("Redis Cluster / KeyDB\n- Sliding Window Rate Limits\n- Feature Cache (TTL 15m)\n- Pub/Sub for WebSockets")]
    end

    subgraph DatabaseTier["Distributed PostGIS & Spatial Sharding"]
        PGPrimary[("PostgreSQL 16 Primary (PostGIS)\n- Spatial indices: GIST(geography)\n- Temporal range partitions")]
        PGReplica1[("Postgres Read Replica 1")]
        PGReplica2[("Postgres Read Replica 2")]
    end

    subgraph MLTier["Model Serving Microservices"]
        Triton["Triton Inference Server / ONNX Runtime GPU\n(Candidate Ranking & GRU Sequence Models)"]
    end

    Cloudflare --> ALB
    ALB --> Node1
    ALB --> Node2
    ALB --> NodeN
    Node1 & Node2 & NodeN <--> RedisCluster
    Node1 & Node2 & NodeN -->|"Writes / Transactions"| PGPrimary
    Node1 & Node2 & NodeN -->|"Reads / History Queries"| PGReplica1 & PGReplica2
    Node1 & Node2 & NodeN -->|"High-throughput gRPC"| Triton
```

---

## 3. Step-by-Step Migration Phases

### Phase 1: Database Migration (SQLite to PostgreSQL + PostGIS)
1. **Engine Interchangeability**: SQLAlchemy 2.0 ORM mappings isolate database-specific queries. Migrating requires updating `DATABASE_URL` from `sqlite:///./next_location.db` to `postgresql+psycopg://user:pass@host:5432/dbname`.
2. **Spatial Native Types**: Replace raw latitude/longitude calculations with PostGIS `GEOGRAPHY(Point, 4326)` columns.
3. **Spatial Indexing**: Add GiST (Generalized Search Tree) indices:
   ```sql
   CREATE INDEX idx_places_geo ON places USING GIST (geography(ST_SetSRID(ST_Point(longitude, latitude), 4326)));
   ```
4. **Range Partitioning**: Partition `check_ins` and `predictions_log` by monthly timestamp ranges (`PARTITION BY RANGE (timestamp)`).

### Phase 2: Distributed Caching & Throttling (In-Memory to Redis)
1. **Sliding Window Rate Limiting**: Replace local dict counters with an atomic Redis Lua script:
   - Evaluates request timestamps in a Redis sorted set (`ZADD`, `ZREMRANGEBYSCORE`, `ZCARD`).
2. **Feature Store Caching**: Store precomputed 37-feature vectors in Redis with an eviction TTL of 15 minutes.
3. **Distributed WebSockets**: Use Redis Pub/Sub to broadcast location updates across multiple FastAPI worker pods.

### Phase 3: Spatial Partitioning via Uber H3
1. **Spatial Sharding**: Check-in events and venue searches are partitioned by Uber H3 Resolution 7/8 hexagons.
2. **Localized Query Routing**: Instead of full-table bounding-box scans, queries compute $k$-ring neighborhoods around the user's current H3 cell (`h3.k_ring(cell, 2)`), hitting small, clustered index partitions.

### Phase 4: Model Serving Decoupling (In-Process to Triton / TorchServe)
1. **Microservice Separation**: When model evaluation volume exceeds single-core CPU capacity, the in-process `ModelService` adapter is replaced with a gRPC client calling a dedicated Triton or TorchServe cluster.
2. **GPU Batching**: Triton provides dynamic batching to group incoming `/predict` requests across concurrent threads, maintaining $< 15\text{ ms}$ GPU latency.
3. **Async Event Sinks**: Prediction logging and user feedback ingestion are decoupled from HTTP request loops by publishing events to Apache Kafka or RabbitMQ.
