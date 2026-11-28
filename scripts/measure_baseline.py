import time
import httpx
import json
import statistics

BASE_URL = "http://127.0.0.1:8000"

def run_benchmarks():
    client = httpx.Client(timeout=10.0)
    print(f"Connecting to {BASE_URL}...")
    # Step 1: Login
    t0 = time.perf_counter()
    login_resp = client.post(f"{BASE_URL}/auth/login", json={"email": "aarav@demo.local", "password": "password123"})
    login_ms = (time.perf_counter() - t0) * 1000
    if login_resp.status_code != 200:
        print(f"Login failed: {login_resp.status_code} {login_resp.text}")
        return

    auth_data = login_resp.json()
    token = auth_data["access_token"]
    user_id = auth_data["user"]["id"]
    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
    print(f"Logged in successfully as {auth_data['user']['email']} (user_id: {user_id})")

    # Define exact frontend endpoints
    tests = [
        ("POST", "/auth/login", {"email": "aarav@demo.local", "password": "password123"}, False),
        ("POST", f"/auth/demo-switch/{user_id}", None, True),
        ("GET", f"/auth/me", None, True),
        ("GET", f"/auth/demo-users", None, True),
        ("GET", f"/privacy/consent", None, True),
        ("GET", f"/history/{user_id}?limit=150", None, True),
        ("GET", f"/history/{user_id}?category=Cafe&limit=150", None, True),
        ("GET", f"/history/{user_id}/export?anonymize=false", None, True),
        ("GET", f"/places/search?q=Coffee&limit=10", None, True),
        ("GET", f"/places/categories", None, True),
        ("GET", f"/places/nearby?lat=12.9716&lon=77.5946&k_ring=2&limit=25", None, True),
        ("POST", "/predict", {
            "user_id": user_id,
            "top_k": 5,
            "include_heatmap": True,
            "include_features": True
        }, True),
        ("GET", "/metrics", None, True),
        ("GET", "/system/telemetry", None, True),
        ("GET", "/system/drift", None, True),
        ("GET", "/metrics/error-analysis", None, True),
        ("GET", "/system/errors", None, True),
        ("GET", "/admin/models", None, True),
        ("POST", "/predict/batch", {
            "user_ids": [user_id, 2],
            "top_k": 3
        }, True),
        ("POST", "/feedback", {
            "prediction_id": 1,
            "is_correct": True,
            "actual_place_id": "plc_metro_mg_road",
            "comment": "Automated baseline benchmark"
        }, True),
        ("POST", "/checkin", {
            "user_id": user_id,
            "place_id": "plc_metro_mg_road",
            "lat": 12.9756,
            "lon": 77.6066,
            "source": "benchmark"
        }, True),
        ("GET", "/health", None, False),
    ]

    results = []

    print("\nStarting 5 runs per endpoint...")
    for method, endpoint, payload, use_auth in tests:
        req_headers = headers if use_auth else {"Content-Type": "application/json"}
        latencies = []
        status_codes = []
        errors = []

        for r in range(5):
            t_start = time.perf_counter()
            try:
                if method == "GET":
                    resp = client.get(f"{BASE_URL}{endpoint}", headers=req_headers)
                else:
                    resp = client.post(f"{BASE_URL}{endpoint}", json=payload, headers=req_headers)
                elapsed = (time.perf_counter() - t_start) * 1000.0
                latencies.append(elapsed)
                status_codes.append(resp.status_code)
                if resp.status_code >= 400:
                    errors.append(f"{resp.status_code}: {resp.text[:80]}")
            except Exception as ex:
                elapsed = (time.perf_counter() - t_start) * 1000.0
                latencies.append(elapsed)
                errors.append(str(ex))
            time.sleep(0.05) # Small pacing

        p50 = statistics.median(latencies)
        max_lat = max(latencies)
        flag = "FLAG (>200ms)" if max_lat > 200 else "OK"
        results.append({
            "method": method,
            "endpoint": endpoint,
            "p50_ms": round(p50, 1),
            "max_ms": round(max_lat, 1),
            "flag": flag,
            "status_codes": list(set(status_codes)),
            "errors": errors
        })

    print("\n" + "="*85)
    print(f"{'Method':<6} {'Endpoint':<45} {'p50 (ms)':<10} {'max (ms)':<10} {'Status':<12} {'Flag'}")
    print("="*85)
    for r in results:
        status_str = ",".join(str(s) for s in r['status_codes'])
        print(f"{r['method']:<6} {r['endpoint'][:44]:<45} {r['p50_ms']:<10} {r['max_ms']:<10} {status_str:<12} {r['flag']}")
    print("="*85)

    with open("docs/baseline_benchmark_results.json", "w") as f:
        json.dump(results, f, indent=2)
    print("Saved results to docs/baseline_benchmark_results.json")

if __name__ == "__main__":
    run_benchmarks()