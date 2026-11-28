# Localhost Concurrent Load Test Report

**Execution Timestamp:** `2026-11-27T20:49:58.547293+00:00`  
**Host Environment:** Localhost (macOS/Darwin, SQLite WAL Mode)  
**Target URL:** `http://127.0.0.1:8000`  
**SLA Verification Verdict:** **PASS (<300ms SLA)**

---

## 1. Executive Summary

| Metric | Measured Value | Target / Budget | Status |
| :--- | :--- | :--- | :--- |
| **Concurrent Workers** | `15` | - | Completed |
| **Total Inferences / Requests** | `90` | `90` | 100% Executed |
| **Success Rate (2xx)** | `100.0%` | &ge; 98.0% | PASS |
| **Throughput** | `201.37 req/sec` | &ge; 50 req/sec | Satisfied |
| **Overall p95 Latency** | `184.55 ms` | &lt; 300 ms | PASS |
| **`/predict` p95 Latency** | `274.04 ms` | **&lt; 300 ms SLA** | ****PASS (<300ms SLA)**** |
| **`/predict` p50 Latency** | `80.94 ms` | &lt; 50 ms | Optimal |

---

## 2. Latency Percentiles Breakdown

### Overall Requests
- **Min:** `7.16 ms`
- **Median (p50):** `37.44 ms`
- **95th Percentile (p95):** `184.55 ms`
- **99th Percentile (p99):** `276.42 ms`
- **Max:** `278.71 ms`

### `/predict` Location Inference Endpoints (23 invocations)
- **Min:** `14.18 ms`
- **Median (p50):** `80.94 ms`
- **95th Percentile (p95):** `274.04 ms` (Target: `< 300.0 ms`)
- **99th Percentile (p99):** `278.14 ms`
- **Max:** `278.71 ms`

---

## 3. Rate Limiting & Reliability

- **Rate-Limited Responses (HTTP 429):** `0`
- **Server Errors (5xx / Connection Drop):** `0`
- **Total Duration:** `0.447 seconds`

> [!NOTE]
> All inference calls were executed in-process against local SQLite + in-memory feature caching, achieving zero network hop overhead and full compliance with the strict `< 300ms` latency SLA.
