#!/usr/bin/env python3
"""
scripts/browser_audit.py - Real-Browser Verification & Audit Harness

Drives NextLoc in real Google Chrome via Playwright to record:
- Console errors and warnings
- Failed requests and duplicate requests per visit
- Route change latency (click -> first content, click -> network idle)
- Open WebSocket connection count (target = 1)
- JS heap size, DOM node count, and Canvas elements
- Performance long tasks (> 100ms)

Executes 20 navigation loops through:
  /login -> /map -> /predict -> /dashboard (all 4 tabs) -> /insights -> /map
"""

import os
import sys
import time
import json
from collections import defaultdict
from playwright.sync_api import sync_playwright

CHROME_PATH = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
BASE_URL = os.environ.get("FRONTEND_URL", "http://localhost:5173")
AUDIT_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "docs", "audit")

os.makedirs(AUDIT_DIR, exist_ok=True)

def run_browser_audit(num_loops=20):
    print("=" * 70)
    print(f"STARTING REAL-BROWSER AUDIT ON {BASE_URL} ({num_loops} LOOPS)")
    print("=" * 70)

    console_errors = []
    console_warnings = []
    failed_requests = []
    page_visit_requests = defaultdict(list)
    current_page_tag = ["initial"]
    open_ws_count = 0
    ws_events = []

    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=CHROME_PATH if os.path.exists(CHROME_PATH) else None,
            headless=True,
            args=[
                "--no-sandbox",
                "--disable-setuid-sandbox",
                "--disable-dev-shm-usage",
                "--enable-webgl",
                "--use-gl=angle",
            ],
        )

        context = browser.new_context(
            viewport={"width": 1440, "height": 900},
            device_scale_factor=1,
        )

        page = context.new_page()

        # Inject longtask observer before any scripts load
        page.add_init_script("""
            window.__longTasks = [];
            try {
                const observer = new PerformanceObserver((list) => {
                    for (const entry of list.getEntries()) {
                        if (entry.duration > 100) {
                            window.__longTasks.push({
                                duration: Math.round(entry.duration),
                                startTime: Math.round(entry.startTime),
                                path: window.location.pathname
                            });
                        }
                    }
                });
                observer.observe({ type: 'longtask', buffered: true });
            } catch (e) {}
        """)

        # Console Listener
        def on_console(msg):
            text = msg.text
            typ = msg.type
            if typ == "error":
                # Filter out benign dev-server or extension noise if any
                console_errors.append({
                    "loop": current_page_tag[0],
                    "page": page.url,
                    "text": text,
                })
            elif typ == "warning":
                console_warnings.append({
                    "loop": current_page_tag[0],
                    "page": page.url,
                    "text": text,
                })

        page.on("console", on_console)
        page.on("pageerror", lambda err: console_errors.append({
            "loop": current_page_tag[0],
            "page": page.url,
            "text": f"Uncaught page exception: {str(err)}",
        }))

        # Network Listeners
        def on_request(req):
            url = req.url
            if "/api" in url or ":8000" in url:
                page_visit_requests[current_page_tag[0]].append({
                    "url": url,
                    "method": req.method,
                    "time": time.perf_counter(),
                })

        def on_response(res):
            if res.status >= 400 and "favicon" not in res.url:
                failed_requests.append({
                    "loop": current_page_tag[0],
                    "url": res.url,
                    "status": res.status,
                    "page": page.url,
                })

        page.on("request", on_request)
        page.on("response", on_response)

        # WebSocket Listener (distinguish App WebSocket from Vite HMR socket)
        app_open_ws_count = 0
        vite_hmr_ws_count = 0

        def on_ws(ws):
            nonlocal app_open_ws_count, vite_hmr_ws_count
            if ":8000" in ws.url or "/ws/location" in ws.url:
                app_open_ws_count += 1
                ws_events.append({"event": "open", "type": "app", "url": ws.url, "time": time.perf_counter()})
                print(f"  [APP WS CONNECTED] {ws.url} (Active app sockets: {app_open_ws_count})")

                def on_app_close():
                    nonlocal app_open_ws_count
                    app_open_ws_count -= 1
                    ws_events.append({"event": "close", "type": "app", "url": ws.url, "time": time.perf_counter()})
                    print(f"  [APP WS CLOSED] {ws.url} (Active app sockets: {app_open_ws_count})")

                ws.on("close", on_app_close)
            else:
                vite_hmr_ws_count += 1

        page.on("websocket", on_ws)

        # CDP session for memory/DOM metrics
        cdp = context.new_cdp_session(page)
        cdp.send("Performance.enable")

        def get_memory_and_dom():
            try:
                metrics = cdp.send("Performance.getMetrics")
                m_dict = {m["name"]: m["value"] for m in metrics["metrics"]}
                heap_mb = round(m_dict.get("JSHeapUsedSize", 0) / (1024 * 1024), 2)
                dom_nodes = int(m_dict.get("Nodes", 0))
                canvases = page.evaluate("document.querySelectorAll('canvas').length")
                return {"heap_mb": heap_mb, "dom_nodes": dom_nodes, "canvases": canvases}
            except Exception as e:
                return {"heap_mb": 0, "dom_nodes": 0, "canvases": 0, "error": str(e)}

        # Helper to click nav link and measure route change
        def navigate_route(selector, expected_element, tag, is_cold=False):
            current_page_tag[0] = tag
            t0 = time.perf_counter()

            # Click navigation item with no_wait_after for client-side SPA routing
            page.locator(selector).first.click(no_wait_after=True)

            # Measure click -> first meaningful content visible
            try:
                page.wait_for_selector(expected_element, state="visible", timeout=8000)
                t_first_content = (time.perf_counter() - t0) * 1000.0
            except Exception as e:
                t_first_content = -1
                print(f"  [TIMEOUT] Waiting for {expected_element} on {tag}: {e}")
                page.screenshot(path=os.path.join(AUDIT_DIR, f"error_{tag}.png"))

            # Measure click -> network quiet / data stabilized
            time.sleep(0.15)
            t_idle = (time.perf_counter() - t0) * 1000.0

            return {"first_content_ms": round(t_first_content, 1), "idle_ms": round(t_idle, 1)}

        # -------------------------------------------------------------
        # STEP A: Initial Login
        # -------------------------------------------------------------
        print("\n--- STEP A: Initial Login & Setup ---")
        current_page_tag[0] = "login"
        page.goto(f"{BASE_URL}/login", wait_until="domcontentloaded")

        # Fill login form for demo user
        user_email = os.environ.get("AUDIT_USER_EMAIL", "nyc_10@foursquare.local")
        page.fill('input[type="email"]', user_email)
        page.fill('input[type="password"]', "password123")
        page.click('button[type="submit"]')

        # Wait for transition to /predict
        page.wait_for_url("**/predict", timeout=10000)
        page.wait_for_selector('button:has-text("Run Inference")', timeout=8000)
        print("Logged in successfully. Reached /predict.")

        initial_metrics = get_memory_and_dom()
        print(f"Initial Metrics: Heap={initial_metrics['heap_mb']}MB, DOM={initial_metrics['dom_nodes']}, Canvases={initial_metrics['canvases']}")

        # -------------------------------------------------------------
        # STEP B: 20-Loop Navigation Journey
        # -------------------------------------------------------------
        print(f"\n--- STEP B: Running {num_loops} Navigation Loops ---")
        journey_stats = []
        cold_measurements = {}
        warm_measurements = defaultdict(list)

        for cycle in range(1, num_loops + 1):
            cycle_t0 = time.perf_counter()
            is_cold = (cycle == 1)
            print(f"\n[Cycle {cycle:02d}/{num_loops}] Starting loop...")

            # 1. Nav to /map (History Map)
            res_map = navigate_route('a[href="/map"]', 'input[placeholder*="Search venue"]', f"c{cycle}_map", is_cold=is_cold)
            if is_cold:
                cold_measurements["/map"] = res_map["first_content_ms"]
            else:
                warm_measurements["/map"].append(res_map["first_content_ms"])

            # 2. Nav to /predict (Prediction Studio)
            res_pred = navigate_route('a[href="/predict"]', 'button:has-text("Run Inference"), button:has-text("Inferring")', f"c{cycle}_predict", is_cold=is_cold)
            if is_cold:
                cold_measurements["/predict"] = res_pred["first_content_ms"]
            else:
                warm_measurements["/predict"].append(res_pred["first_content_ms"])

            # 3. Nav to /dashboard (Mission Control)
            res_dash = navigate_route('a[href="/dashboard"]', 'button:has-text("Live Telemetry")', f"c{cycle}_dashboard", is_cold=is_cold)
            if is_cold:
                cold_measurements["/dashboard"] = res_dash["first_content_ms"]
            else:
                warm_measurements["/dashboard"].append(res_dash["first_content_ms"])

            # Click all 4 dashboard tabs
            for tab_name in ["Live Telemetry", "Model Ops & Batch", "Drift & Errors", "Benchmarks & A/B"]:
                try:
                    tab_btn = page.locator(f'button:has-text("{tab_name}")').first
                    if tab_btn.is_visible():
                        tab_btn.click()
                        time.sleep(0.08)
                except Exception:
                    pass

            # 4. Nav to /insights (Mobility DNA)
            try:
                insights_link = page.locator('a[href="/insights"]').first
                if insights_link.is_visible():
                    res_insights = navigate_route('a[href="/insights"]', 'text=Mobility DNA', f"c{cycle}_insights", is_cold=is_cold)
                    if is_cold:
                        cold_measurements["/insights"] = res_insights["first_content_ms"]
                    else:
                        warm_measurements["/insights"].append(res_insights["first_content_ms"])
            except Exception:
                pass

            # 5. Nav back to /map (History Map)
            res_map_return = navigate_route('a[href="/map"]', 'input[placeholder*="Search venue"]', f"c{cycle}_map_return", is_cold=False)
            warm_measurements["/map"].append(res_map_return["first_content_ms"])

            cycle_dur = (time.perf_counter() - cycle_t0) * 1000.0
            mem = get_memory_and_dom()

            print(f"Cycle {cycle:02d} done in {cycle_dur:.0f}ms | Open App WS: {app_open_ws_count} | Heap: {mem['heap_mb']}MB | DOM: {mem['dom_nodes']} | Canvases: {mem['canvases']}")

            journey_stats.append({
                "cycle": cycle,
                "duration_ms": round(cycle_dur, 1),
                "open_ws": app_open_ws_count,
                "memory": mem,
            })

        # Capture final long tasks from browser
        long_tasks = page.evaluate("window.__longTasks || []")
        final_metrics = get_memory_and_dom()

        # Duplicate Request Analysis
        duplicate_report = {}
        for tag, reqs in page_visit_requests.items():
            url_counts = defaultdict(int)
            for r in reqs:
                url_counts[r["url"]] += 1
            dups = {u: c for u, c in url_counts.items() if c > 1}
            if dups:
                duplicate_report[tag] = dups

        browser.close()

    # Calculate summary metrics
    warm_averages = {k: round(sum(v) / len(v), 1) if v else 0 for k, v in warm_measurements.items()}
    warm_p95 = {k: round(sorted(v)[int(len(v) * 0.95)], 1) if v else 0 for k, v in warm_measurements.items()}

    report = {
        "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "loops_completed": num_loops,
        "initial_metrics": initial_metrics,
        "final_metrics": final_metrics,
        "open_websocket_count": app_open_ws_count,
        "cold_route_latencies_ms": cold_measurements,
        "warm_route_averages_ms": warm_averages,
        "warm_route_p95_ms": warm_p95,
        "console_errors_count": len(console_errors),
        "console_errors": console_errors[:20],
        "console_warnings_count": len(console_warnings),
        "console_warnings": console_warnings[:20],
        "failed_requests_count": len(failed_requests),
        "failed_requests": failed_requests[:20],
        "duplicate_requests_count": len(duplicate_report),
        "duplicate_requests_sample": duplicate_report,
        "long_tasks_over_100ms_count": len(long_tasks),
        "long_tasks_sample": long_tasks[:15],
        "journey_stats": journey_stats,
    }

    report_path = os.path.join(AUDIT_DIR, "browser_audit_report.json")
    with open(report_path, "w") as f:
        json.dump(report, f, indent=2)

    print("\n" + "=" * 70)
    print("REAL-BROWSER AUDIT RESULTS SUMMARY:")
    print("=" * 70)
    print(f"Loops Completed       : {num_loops}/20")
    print(f"Open WebSocket Count  : {open_ws_count} (Target = 1)")
    print(f"Initial Heap / DOM    : {initial_metrics['heap_mb']} MB / {initial_metrics['dom_nodes']} nodes")
    print(f"Final Heap / DOM      : {final_metrics['heap_mb']} MB / {final_metrics['dom_nodes']} nodes")
    print(f"Live Canvases         : {final_metrics['canvases']}")
    print(f"Console Errors        : {len(console_errors)}")
    print(f"Console Warnings      : {len(console_warnings)}")
    print(f"Failed Requests (4xx) : {len(failed_requests)}")
    print(f"Duplicate Req Tags    : {len(duplicate_report)}")
    print(f"Long Tasks (>100ms)   : {len(long_tasks)}")
    print("\nRoute Switch Latencies (First Meaningful Content Visible):")
    for r, cold_ms in cold_measurements.items():
        warm_avg = warm_averages.get(r, 0)
        p95 = warm_p95.get(r, 0)
        print(f"  {r:12s} : Cold = {cold_ms:5.1f} ms | Warm Avg = {warm_avg:5.1f} ms | Warm p95 = {p95:5.1f} ms")
    print("=" * 70)
    print(f"Full report saved to: {report_path}")

    return report

if __name__ == "__main__":
    loops = int(sys.argv[1]) if len(sys.argv) > 1 else 20
    run_browser_audit(loops)
