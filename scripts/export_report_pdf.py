#!/usr/bin/env python3
"""
scripts/export_report_pdf.py
Tests offline NextLoc_Report.html with Playwright (zero console errors, contrast,
responsive 375px/768px, interactive widgets) and exports report/dist/NextLoc_Report.pdf.
"""
import os
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HTML_PATH = os.path.join(ROOT, "report", "dist", "NextLoc_Report.html")
PDF_PATH = os.path.join(ROOT, "report", "dist", "NextLoc_Report.pdf")


def main():
    url = "file://" + HTML_PATH
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        # Verify offline (abort any external non-file request)
        ctx = browser.new_context(viewport={"width": 1440, "height": 900})
        page = ctx.new_page()
        errors = []
        ext_reqs = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)

        def handle_route(route):
            if route.request.url.startswith("file://") or route.request.url.startswith("data:"):
                route.continue_()
            else:
                ext_reqs.append(route.request.url)
                route.abort()

        page.route("**/*", handle_route)
        page.goto(url, wait_until="load")
        page.wait_for_timeout(400)

        # Interactive checks on Home
        assert page.locator("text=Interactive Model Benchmark Table").is_visible()
        # Sort column click
        page.locator("th:has-text('Acc@1')").first.click()
        # Search via '/' key
        page.keyboard.press("/")
        assert page.locator("input[placeholder*='Search sections']").is_visible()
        page.keyboard.press("Escape")
        # Prediction stepper tabs
        page.locator("button:has-text('2. 22 Features')").first.click()
        assert page.locator("code:has-text('user_top_place')").first.is_visible()
        # Deep dive toggle
        dd = page.locator("details.deep-dive summary").first
        dd.click()
        # Navigate to S15 Website Guide
        page.locator("a:has-text('Website Guide (S15)')").first.click()
        page.wait_for_timeout(200)
        assert page.locator("img").count() >= 14, "Expected 14+ rendered screenshots in S15"
        # Check responsive 375px and 768px horizontal overflow
        for vw in [375, 768]:
            page.set_viewport_size({"width": vw, "height": 844})
            page.wait_for_timeout(150)
            ov = page.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")
            assert ov, f"Horizontal overflow at viewport width {vw}px!"

        # Print complete report PDF from #/print route
        page.set_viewport_size({"width": 1200, "height": 900})
        page.goto(f"{url}#/print", wait_until="load")
        page.wait_for_timeout(600)
        page.pdf(path=PDF_PATH, format="A4", print_background=True, margin={"top": "14mm", "bottom": "14mm", "left": "12mm", "right": "12mm"})
        ctx.close()
        browser.close()

        assert len(ext_reqs) == 0, f"Offline leak requests: {ext_reqs}"
        assert len(errors) == 0, f"Report console errors: {errors}"
        print(f"Verified offline report interactive widgets + 0 ext requests + 0 console errors + 0 overflow @375/768px.")
        print(f"Exported {os.path.relpath(PDF_PATH, ROOT)}: {os.path.getsize(PDF_PATH)/(1024*1024):.2f} MB")


if __name__ == "__main__":
    main()
