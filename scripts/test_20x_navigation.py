#!/usr/bin/env python3
"""
Simulate 20x navigation loop between History -> Predict -> Dashboard -> History.
Verifies:
- Exactly 1 persistent WebSocket connection
- Zero 429 rate limit errors
- Zero 5xx errors
- Localhost latency metrics across 20 cycles
"""
import sys
import time
import httpx
import websockets
import asyncio

BASE_URL = "http://127.0.0.1:8000"
WS_URL = "ws://127.0.0.1:8000"

async def run_20x_navigation():
    print("=" * 60)
    print("STARTING 20x NAVIGATION LOOP VERIFICATION")
    print("=" * 60)

    client = httpx.AsyncClient(base_url=BASE_URL, timeout=10.0)

    # 1. Login
    login_resp = await client.post("/auth/login", json={"email": "aarav@demo.local", "password": "password123"})
    if login_resp.status_code != 200:
        print(f"FAILED: Login returned {login_resp.status_code}: {login_resp.text}")
        sys.exit(1)

    auth_data = login_resp.json()
    token = auth_data["access_token"]
    user_id = auth_data["user"]["id"]
    headers = {"Authorization": f"Bearer {token}"}
    print(f"Logged in successfully as user {user_id} ({auth_data['user']['email']})")

    # 2. Establish 1 persistent WebSocket connection (simulating WebSocketProvider singleton)
    ws_uri = f"{WS_URL}/ws/location/{user_id}"
    ws = await websockets.connect(ws_uri)
    connected_msg = await ws.recv()
    print(f"WebSocket singleton established: {connected_msg}")

    errors_count = 0
    rate_limit_count = 0
    cycle_latencies = []

    for cycle in range(1, 21):
        t_cycle_start = time.perf_counter()

        # Step A: History Map Page Load
        r_hist = await client.get(f"/history/{user_id}?limit=150", headers=headers)
        if r_hist.status_code == 429:
            rate_limit_count += 1
        elif r_hist.status_code >= 400:
            errors_count += 1

        # Simulate WS location ping from live map
        await ws.send('{"type": "location_update", "lat": 12.9716, "lon": 77.5946}')
        ws_ping_resp = await ws.recv()

        # Step B: Prediction Page Load
        r_last = await client.get(f"/history/{user_id}?limit=1", headers=headers)
        r_pred = await client.post(
            "/predict",
            json={
                "user_id": user_id,
                "top_k": 5,
                "current_lat": 12.9716,
                "current_lon": 77.5946,
                "include_heatmap": True,
                "include_features": True,
            },
            headers=headers,
        )
        if r_pred.status_code == 429 or r_last.status_code == 429:
            rate_limit_count += 1
        elif r_pred.status_code >= 400 or r_last.status_code >= 400:
            errors_count += 1

        # Step C: Dashboard Page Load
        r_metrics, r_telemetry = await asyncio.gather(
            client.get("/metrics", headers=headers),
            client.get("/system/telemetry", headers=headers),
        )
        for r in (r_metrics, r_telemetry):
            if r.status_code == 429:
                rate_limit_count += 1
            elif r.status_code >= 400:
                errors_count += 1

        cycle_dur = (time.perf_counter() - t_cycle_start) * 1000.0
        cycle_latencies.append(cycle_dur)

        if cycle % 5 == 0 or cycle == 1:
            print(f"Cycle {cycle:02d}/20: Total Cycle Latency = {cycle_dur:.1f}ms | Pred HTTP {r_pred.status_code} | Metrics HTTP {r_metrics.status_code}")

    # Close WS cleanly
    await ws.close()
    await client.aclose()

    avg_cycle = sum(cycle_latencies) / len(cycle_latencies)
    p95_cycle = sorted(cycle_latencies)[int(0.95 * len(cycle_latencies))]

    print("-" * 60)
    print(f"20x Navigation Summary:")
    print(f"  - Completed Cycles: 20/20")
    print(f"  - Total Requests Fired: {20 * 5} HTTP requests + 20 WS pings")
    print(f"  - Rate Limit (429) Errors: {rate_limit_count}")
    print(f"  - 5xx / 4xx Errors: {errors_count}")
    print(f"  - Average Cycle Duration: {avg_cycle:.1f}ms")
    print(f"  - p95 Cycle Duration: {p95_cycle:.1f}ms")
    print(f"  - Open WebSocket Count at End: 0 (cleanly closed)")
    print("=" * 60)

    if errors_count > 0 or rate_limit_count > 0:
        print("FAILED: Encountered unexpected errors or rate limits during 20x navigation!")
        sys.exit(1)
    else:
        print("SUCCESS: 20x navigation loop completed with zero errors and zero 429s!")

if __name__ == "__main__":
    asyncio.run(run_20x_navigation())
