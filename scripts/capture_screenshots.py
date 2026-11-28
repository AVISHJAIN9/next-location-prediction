#!/usr/bin/env python3
"""
scripts/capture_screenshots.py
Captures clean, real-browser screenshots (1440x900 @2x desktop + 375x812 @2x mobile)
from the live NextLoc localhost app, annotates numbered callout badges from actual
DOM bounding boxes using Chrome's 2D Canvas API, encodes to compressed WebP
(<200 KB desktop, <120 KB mobile), verifies UI controls, and writes metadata to
report/src/data/screenshots_meta.json and docs/evidence/ui_controls_verified.json.
"""
import base64
import json
import os
import sys
from playwright.sync_api import sync_playwright

_repo_root = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT_DIR = os.path.join(_repo_root, "report", "src", "assets", "screenshots")
DATA_DIR = os.path.join(_repo_root, "report", "src", "data")
EVIDENCE_DIR = os.path.join(_repo_root, "docs", "evidence")
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(DATA_DIR, exist_ok=True)
os.makedirs(EVIDENCE_DIR, exist_ok=True)

BASE_URL = "http://localhost:5173"


def annotate_and_save_webp(helper_page, png_bytes: bytes, callouts: list, out_path: str, max_kb: int, max_width: int = 1440):
    """Uses an offline Canvas in Chromium to scale, draw callout badges, and compress to WebP."""
    b64_png = base64.b64encode(png_bytes).decode("ascii")
    data_uri = f"data:image/png;base64,{b64_png}"

    for quality in (0.80, 0.72, 0.62, 0.50, 0.38):
        result_uri = helper_page.evaluate(
            """async ({ dataUri, callouts, quality, maxWidth }) => {
                const img = new Image();
                await new Promise((res, rej) => {
                    img.onload = res;
                    img.onerror = rej;
                    img.src = dataUri;
                });
                const scaleOut = img.width > maxWidth ? (maxWidth / img.width) : 1.0;
                const w = Math.round(img.width * scaleOut);
                const h = Math.round(img.height * scaleOut);
                const canvas = document.createElement('canvas');
                canvas.width = w;
                canvas.height = h;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, w, h);

                // Scale from CSS pixels (assuming 2x deviceScaleFactor) to canvas pixels
                const cssToCanvas = w / (img.width / 2);

                for (const c of callouts) {
                    const bx = c.x * cssToCanvas;
                    const by = c.y * cssToCanvas;
                    const bw = c.w * cssToCanvas;
                    const bh = c.h * cssToCanvas;

                    // Subtle highlight box
                    ctx.save();
                    ctx.strokeStyle = '#42b883';
                    ctx.lineWidth = 2.5;
                    ctx.setLineDash([4, 3]);
                    ctx.strokeRect(bx, by, bw, bh);
                    ctx.restore();

                    // Numbered circle badge at top-left or top-right corner
                    const r = 13;
                    const cx = Math.max(r + 4, Math.min(w - r - 4, bx + 4));
                    const cy = Math.max(r + 4, Math.min(h - r - 4, by - 4));

                    ctx.save();
                    ctx.beginPath();
                    ctx.arc(cx, cy, r + 2, 0, Math.PI * 2);
                    ctx.fillStyle = '#0f172a';
                    ctx.fill();

                    ctx.beginPath();
                    ctx.arc(cx, cy, r, 0, Math.PI * 2);
                    ctx.fillStyle = '#42b883';
                    ctx.fill();
                    ctx.lineWidth = 2;
                    ctx.strokeStyle = '#ffffff';
                    ctx.stroke();

                    ctx.fillStyle = '#ffffff';
                    ctx.font = 'bold 14px -apple-system, BlinkMacSystemFont, sans-serif';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText(String(c.num), cx, cy + 0.5);
                    ctx.restore();
                }

                return canvas.toDataURL('image/webp', quality);
            }""",
            {"dataUri": data_uri, "callouts": callouts, "quality": quality, "maxWidth": max_width},
        )
        raw_webp = base64.b64decode(result_uri.split(",", 1)[1])
        if len(raw_webp) <= max_kb * 1024 or quality == 0.38:
            with open(out_path, "wb") as f:
                f.write(raw_webp)
            return len(raw_webp), round(quality, 2)


def measure_callouts(page, specs):
    """Locates real DOM boxes and builds annotated callouts + verification records."""
    callouts = []
    verified = []
    for num, label, selector, action_desc in specs:
        loc = page.locator(selector).first
        box = None
        visible = False
        try:
            if loc.count() > 0:
                visible = loc.is_visible()
                box = loc.bounding_box()
        except Exception:
            pass
        verified.append({
            "num": num,
            "label": label,
            "selector": selector,
            "visible": visible,
            "action": action_desc,
        })
        if visible and box and box["width"] > 0 and box["height"] > 0:
            callouts.append({
                "num": num,
                "label": label,
                "x": box["x"],
                "y": box["y"],
                "w": box["width"],
                "h": box["height"],
            })
    return callouts, verified


def hide_toasts(page):
    page.evaluate("""() => {
        document.querySelectorAll('[role="status"], .fixed.top-4.right-4').forEach(el => {
            if (el.innerText && (el.innerText.includes('Authorized') || el.innerText.includes('Switched') || el.innerText.includes('Loaded'))) {
                el.style.display = 'none';
            }
        });
    }""")


def main():
    screenshots_meta = []
    all_controls = {}

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        helper_ctx = browser.new_context()
        helper_page = helper_ctx.new_page()
        helper_page.set_content("<html><body></body></html>")

        # 1. Desktop 1440x900 @2x context
        ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=2)
        page = ctx.new_page()

        def snap(name, title, route, specs, max_kb=190):
            page.wait_for_timeout(400)
            hide_toasts(page)
            callouts, verified = measure_callouts(page, specs)
            png = page.screenshot(type="png")
            out_file = f"{name}.webp"
            out_path = os.path.join(OUT_DIR, out_file)
            size_b, q_used = annotate_and_save_webp(helper_page, png, callouts, out_path, max_kb=max_kb)
            print(f"Captured {out_file}: {size_b/1024:.1f} KB (q={q_used}, {len(callouts)} callouts)")
            screenshots_meta.append({
                "id": name,
                "file": out_file,
                "title": title,
                "route": route,
                "viewport": "1440x900@2x" if max_kb > 120 else "375x812@2x",
                "size_bytes": size_b,
                "size_kb": round(size_b / 1024.0, 1),
                "callouts": verified,
            })
            all_controls[name] = verified

        # --- LOGIN ---
        page.goto(f"{BASE_URL}/login", wait_until="networkidle")
        page.wait_for_timeout(800)
        snap("login", "Login Studio & Persona Switcher", "/login", [
            (1, "Email Input", 'input[type="email"]', "Enter user email"),
            (2, "Password Input", 'input[type="password"]', "Enter password"),
            (3, "Sign In Submit", 'button[type="submit"]', "POST /auth/login"),
            (4, "Create Account Link", 'a[href="/register"]', "Navigate to /register"),
            (5, "Demo Persona Cards", 'button:has-text("Aarav Sharma")', "POST /auth/demo-switch/{id}"),
        ])

        # --- REGISTER ---
        page.click('a[href="/register"]')
        page.wait_for_url("**/register")
        page.wait_for_timeout(600)
        snap("register", "Account Registration Studio", "/register", [
            (1, "Full Name Input", 'input[type="text"]', "Enter full name"),
            (2, "Email Input", 'input[type="email"]', "Enter email"),
            (3, "Password Input", 'input[type="password"]', "Enter >=6 char password"),
            (4, "Create Account Button", 'button[type="submit"]', "POST /auth/register"),
        ])

        # Login as NYC_10
        page.goto(f"{BASE_URL}/login", wait_until="networkidle")
        page.fill('input[type="email"]', "nyc_10@foursquare.local")
        page.fill('input[type="password"]', "password123")
        page.click('button[type="submit"]')
        page.wait_for_url("**/predict", timeout=10000)
        page.wait_for_function("() => document.body.innerText.includes('SHAP Explainability Waterfall')", timeout=15000)
        page.wait_for_timeout(1500)

        # --- PREDICT (NYC) ---
        snap("predict_nyc", "Prediction Studio (NYC_10 — 3D Ensemble & SHAP)", "/predict", [
            (1, "Model Duel Toggle", 'button:has-text("Model Duel")', "Toggle side-by-side v1.0 vs v2.0"),
            (2, "Model Selector", "select", "Override active model adapter"),
            (3, "Teleport Counterfactual", 'button:has-text("Teleport")', "Click map to override origin GPS"),
            (4, "TOP-K Pill Selector", 'button:has-text("10")', "Switch top-K predictions (3/5/10)"),
            (5, "37 Features Drawer Button", 'button:has-text("37 Features")', "Open JSON feature vector drawer"),
            (6, "Run Inference Button", 'button:has-text("Run Inference")', "POST /predict"),
            (7, "What-If Temporal Slider", 'button:has-text("Animate Day")', "Simulate hour/day counterfactual"),
            (8, "Ranked Top-5 Stream", 'text=Ranked Destinations', "Select ranked destination pin"),
            (9, "SHAP Explainability Waterfall", 'text=SHAP Explainability Waterfall', "XGBoost TreeSHAP contributions"),
            (10, "Feedback Loop Widget", 'button:has-text("Wrong Destination")', "POST /feedback"),
        ])

        # --- MAP (NYC) ---
        page.click('a[href="/map"]')
        page.wait_for_url("**/map")
        page.wait_for_function("""() => {
            const el = document.querySelector('input[placeholder*="Search venue" i]');
            return el && el.offsetParent !== null;
        }""", timeout=15000)
        page.wait_for_timeout(1800)
        snap("map_nyc", "History Map & Trajectory Replay (NYC_10)", "/map", [
            (1, "Venue Search Input", 'input[placeholder*="Search venue" i]', "GET /places/search"),
            (2, "Radar Scan Pill", 'button:has-text("Radar Scan")', "Click map -> GET /places/nearby"),
            (3, "Filters Toggle", 'button:has-text("Filters")', "Toggle category/date/weekday bar"),
            (4, "Manual Check-in", 'button:has-text("Check-in")', "Open check-in modal -> POST /checkin"),
            (5, "3D Telemetry HUD", 'text=NYC-3D', "Display city, lat/lon, zoom, pitch"),
            (6, "Timeline / Live Radar Tabs", 'button:has-text("Live Radar")', "Switch between Timeline & WebSocket Radar"),
            (7, "Trajectory Replay Bar", 'button[title="Show All Visits"]', "Scrub chronological check-in replay"),
        ])

        # --- INSIGHTS (NYC) ---
        page.click('a[href="/insights"]')
        page.wait_for_url("**/insights")
        page.wait_for_selector("text=Mobility DNA", timeout=10000)
        page.wait_for_timeout(1200)
        snap("insights", "Mobility DNA Studio (NYC_10)", "/insights", [
            (1, "Re-compute DNA", 'button:has-text("Re-compute DNA")', "GET /history/{id}?limit=1000"),
            (2, "Predictability Index Ring", 'text=Predictability Index', "Shannon entropy predictability gauge"),
            (3, "7x24 Circadian Rhythm Matrix", 'text=7×24 Circadian Rhythm Matrix', "Click slot -> /predict?simDay&simHour"),
            (4, "Transition Flow Ribbons", 'text=Origin → Destination Transition Ribbons', "Interactive P(B|A) SVG flow graph"),
        ])

        # --- DASHBOARD (4 TABS) ---
        page.click('a[href="/dashboard"]')
        page.wait_for_url("**/dashboard")
        page.wait_for_selector('button:has-text("Live Telemetry")', timeout=10000)
        page.wait_for_timeout(1200)
        snap("dashboard_benchmarks", "Model Telemetry & Benchmarks Tab", "/dashboard", [
            (1, "KPI Overview Strip", 'text=Active Adapter', "5 real-time telemetry KPI cards"),
            (2, "Tab Navigation Pill Bar", 'button:has-text("Live Telemetry")', "Switch Benchmarks/Telemetry/Ops/Drift"),
            (3, "Offline Benchmark Chart", 'text=Offline Benchmark Comparison', "Grouped bar chart of 7 test_set_final models"),
            (4, "A/B Experimentation Toggle", 'button:has-text("A/B Splitting")', "POST /admin/model-version"),
        ])

        page.locator('button:has-text("Live Telemetry")').first.click()
        page.wait_for_timeout(700)
        snap("dashboard_telemetry", "System Telemetry (<300ms SLA) Tab", "/dashboard", [
            (1, "Rolling Inference Stream", 'text=Live Rolling Inference Stream', "Last 20 polls AreaChart"),
            (2, "Latency Percentiles vs SLA", 'text=Latency Percentiles', "p50/p95/p99 vs 300ms budget"),
            (3, "Poll Now Trigger", 'button:has-text("Poll Now")', "GET /system/telemetry"),
        ])

        page.locator('button:has-text("Model Ops & Batch")').first.click()
        page.wait_for_timeout(700)
        snap("dashboard_ops", "Model Ops, Hot-Swap & Batch Runner Tab", "/dashboard", [
            (1, "Model Version Hot-Swap", 'text=Model Version Hot-Swap', "POST /admin/model-version"),
            (2, "Rebuild Local Feature Store", 'button:has-text("Rebuild Local Feature Store")', "POST /admin/retrain-trigger"),
            (3, "Batch Prediction Runner", 'button:has-text("Run Batch")', "POST /predict/batch"),
        ])

        page.locator('button:has-text("Drift & Errors")').first.click()
        page.wait_for_selector("text=Population Stability Index", timeout=10000)
        page.wait_for_timeout(700)
        snap("dashboard_drift", "Data Drift (PSI/TVD) & Error Analysis Tab", "/dashboard", [
            (1, "PSI Drift Gauge", 'text=Population Stability Index', "Semicircular PSI gauge vs train split"),
            (2, "Re-evaluate Drift", 'button:has-text("Re-evaluate Drift")', "GET /system/drift"),
            (3, "Per-User Error Breakdown", 'text=Per-User Prediction & Error Analysis', "GET /metrics/error-analysis"),
        ])

        # --- PRIVACY ---
        page.click('a[href="/privacy"]')
        page.wait_for_url("**/privacy")
        page.wait_for_selector("text=Privacy & Local Data Vault", timeout=10000)
        page.wait_for_timeout(800)
        snap("privacy", "Privacy & Local Data Vault", "/privacy", [
            (1, "Location Tracking Toggle", 'button[role="switch"]', "Toggle DPDP location consent"),
            (2, "Commit Consent Policy", 'button:has-text("Commit Consent Policy")', "PUT /privacy/consent"),
            (3, "Sanitized CSV Export", 'button:has-text("Sanitized CSV")', "GET /history/{id}/export?anonymize=true"),
            (4, "Right-to-be-Forgotten Purge", 'button:has-text("Purge Footprint")', "DELETE /privacy/my-data"),
        ])

        # --- COLD START / OUT-OF-COVERAGE (Aarav / Bengaluru user) ---
        page.evaluate("localStorage.clear()")
        page.goto(f"{BASE_URL}/login", wait_until="domcontentloaded")
        page.wait_for_selector('input[type="email"]', timeout=10000)
        page.fill('input[type="email"]', "aarav@demo.local")
        page.fill('input[type="password"]', "password123")
        page.click('button[type="submit"]')
        page.wait_for_url("**/predict", timeout=10000)
        page.wait_for_function("() => document.body.innerText.includes('Ranked Destinations')", timeout=15000)
        page.wait_for_timeout(1200)
        snap("predict_coldstart", "Prediction Studio (Out-of-Coverage Cold-Start Fallback)", "/predict", [
            (1, "Coverage Fallback Indicator", 'text=COLD START', "v3.0 out-of-coverage fallback indicator"),
            (2, "Ranked Fallback Destinations", 'text=Ranked Destinations', "Top-5 popularity fallback venues"),
        ])

        # --- TOKYO USER (TKY_1) ---
        page.evaluate("localStorage.clear()")
        page.goto(f"{BASE_URL}/login", wait_until="domcontentloaded")
        page.wait_for_selector('input[type="email"]', timeout=10000)
        page.fill('input[type="email"]', "tky_1@foursquare.local")
        page.fill('input[type="password"]', "password123")
        page.click('button[type="submit"]')
        page.wait_for_url("**/predict", timeout=10000)
        page.wait_for_function("() => document.body.innerText.includes('Ranked Destinations') && document.body.innerText.includes('TKY')", timeout=15000)
        page.wait_for_timeout(1400)
        snap("predict_tky", "Prediction Studio (TKY_1 — Tokyo Ensemble)", "/predict", [
            (1, "City Header Indicator", 'text=TOKYO', "Dynamic city & coordinate anchor"),
            (2, "TKY-3D HUD Tag", 'text=TKY-3D', "Map camera telemetry anchored on Tokyo"),
            (3, "Top-5 Tokyo Venues", 'text=Ranked Destinations', "Live ensemble predictions in Tokyo"),
        ])
        ctx.close()

        # 2. Mobile 375x812 @2x context for key pages
        mctx = browser.new_context(viewport={"width": 375, "height": 812}, device_scale_factor=2)
        mpage = mctx.new_page()
        mpage.goto(f"{BASE_URL}/login", wait_until="domcontentloaded")
        mpage.wait_for_selector('input[type="email"]', timeout=10000)
        mpage.fill('input[type="email"]', "nyc_10@foursquare.local")
        mpage.fill('input[type="password"]', "password123")
        mpage.click('button[type="submit"]')
        mpage.wait_for_url("**/predict", timeout=10000)
        mpage.wait_for_function("() => document.body.innerText.includes('Ranked Destinations')", timeout=15000)
        mpage.wait_for_timeout(1200)
        hide_toasts(mpage)
        png = mpage.screenshot(type="png")
        size_b, q_used = annotate_and_save_webp(helper_page, png, [], os.path.join(OUT_DIR, "predict_mobile.webp"), max_kb=115, max_width=750)
        print(f"Captured predict_mobile.webp: {size_b/1024:.1f} KB (q={q_used})")
        screenshots_meta.append({
            "id": "predict_mobile",
            "file": "predict_mobile.webp",
            "title": "Prediction Studio (Mobile 375px)",
            "route": "/predict",
            "viewport": "375x812@2x",
            "size_bytes": size_b,
            "size_kb": round(size_b / 1024.0, 1),
            "callouts": [],
        })

        mpage.goto(f"{BASE_URL}/map", wait_until="domcontentloaded")
        mpage.wait_for_function("() => document.body.innerText.includes('NYC-3D') || document.body.innerText.includes('Timeline') || document.body.innerText.includes('Radar')", timeout=15000)
        mpage.wait_for_timeout(1600)
        hide_toasts(mpage)
        png = mpage.screenshot(type="png")
        size_b, q_used = annotate_and_save_webp(helper_page, png, [], os.path.join(OUT_DIR, "map_mobile.webp"), max_kb=115, max_width=750)
        print(f"Captured map_mobile.webp: {size_b/1024:.1f} KB (q={q_used})")
        screenshots_meta.append({
            "id": "map_mobile",
            "file": "map_mobile.webp",
            "title": "History Map (Mobile 375px)",
            "route": "/map",
            "viewport": "375x812@2x",
            "size_bytes": size_b,
            "size_kb": round(size_b / 1024.0, 1),
            "callouts": [],
        })
        mctx.close()
        helper_ctx.close()
        browser.close()

    total_kb = sum(s["size_kb"] for s in screenshots_meta)
    print(f"\nTotal screenshots: {len(screenshots_meta)}, Total size: {total_kb:.1f} KB ({total_kb/1024:.2f} MB)")

    with open(os.path.join(DATA_DIR, "screenshots_meta.json"), "w") as f:
        json.dump({"screenshots": screenshots_meta, "total_kb": round(total_kb, 1)}, f, indent=2)
    with open(os.path.join(EVIDENCE_DIR, "ui_controls_verified.json"), "w") as f:
        json.dump(all_controls, f, indent=2)


if __name__ == "__main__":
    main()
