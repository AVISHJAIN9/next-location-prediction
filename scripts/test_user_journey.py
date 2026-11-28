import time
import httpx
import json

BASE_URL = "http://127.0.0.1:8000"

def test_full_journey(iterations=5):
    client = httpx.Client(timeout=10.0)
    print(f"Running Full User Journey ({iterations} cycles)...")

    # 1. Login
    resp = client.post(f"{BASE_URL}/auth/login", json={"email": "aarav@demo.local", "password": "password123"})
    assert resp.status_code == 200, f"Login failed: {resp.text}"
    data = resp.json()
    token = data["access_token"]
    user_id = data["user"]["id"]
    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
    print(f"Logged in user {user_id}. Testing journey...")

    journey_log = []
    error_count = 0
    warning_count = 0
    status_counts = {}

    for i in range(1, iterations + 1):
        print(f"\n--- Cycle {i}/{iterations} ---")
        steps = [
            ("GET", f"/privacy/consent", None),
            ("PUT", f"/privacy/consent", {"location_tracking_allowed": True, "analytics_allowed": True}),
            ("GET", f"/history/{user_id}?limit=150", None),
            ("GET", f"/history/{user_id}?category=Cafe&limit=150", None),
            ("GET", f"/places/search?q=Metro&limit=5", None),
            ("POST", "/predict", {"user_id": user_id, "top_k": 5, "include_heatmap": True, "include_features": True}),
            ("POST", "/predict", {"user_id": user_id, "top_k": 3, "timestamp": "2026-11-28T14:30:00"}),
            ("GET", "/metrics", None),
            ("GET", "/system/telemetry", None),
            ("GET", "/admin/models", None),
            ("GET", "/system/drift", None),
            ("GET", "/metrics/error-analysis", None),
            ("GET", "/system/errors", None),
            ("GET", f"/history/{user_id}?limit=50", None),
        ]

        for method, endpoint, payload in steps:
            t0 = time.perf_counter()
            try:
                if method == "GET":
                    r = client.get(f"{BASE_URL}{endpoint}", headers=headers)
                elif method == "PUT":
                    r = client.put(f"{BASE_URL}{endpoint}", json=payload, headers=headers)
                else:
                    r = client.post(f"{BASE_URL}{endpoint}", json=payload, headers=headers)
                dur = (time.perf_counter() - t0) * 1000
                st = r.status_code
                status_counts[st] = status_counts.get(st, 0) + 1
                if st >= 400:
                    error_count += 1
                    print(f"  [ERROR] {method} {endpoint} -> {st}: {r.text[:120]}")
                    journey_log.append({"cycle": i, "step": f"{method} {endpoint}", "status": st, "duration": dur, "error": r.text})
                elif dur > 200:
                    warning_count += 1
                    print(f"  [SLOW] {method} {endpoint} -> {st} in {dur:.1f}ms")
                    journey_log.append({"cycle": i, "step": f"{method} {endpoint}", "status": st, "duration": dur})
            except Exception as e:
                error_count += 1
                print(f"  [EXC] {method} {endpoint} -> {e}")
                journey_log.append({"cycle": i, "step": f"{method} {endpoint}", "error": str(e)})

    print("\n" + "="*60)
    print("JOURNEY SUMMARY:")
    print(f"Status distribution: {status_counts}")
    print(f"Total Errors (4xx/5xx): {error_count}")
    print(f"Slow requests (>200ms): {warning_count}")
    print("="*60)

    with open("docs/user_journey_baseline.json", "w") as f:
        json.dump(journey_log, f, indent=2)

if __name__ == "__main__":
    test_full_journey(5)
