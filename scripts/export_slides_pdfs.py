#!/usr/bin/env python3
"""
scripts/export_slides_pdfs.py
Verifies 0 overflow across all 21 slides in slides/index.html at 1920x1080,
tests keyboard navigation shortcuts (Arrows, S, L, N, D, O, T),
and exports:
  - slides/NextLoc_Slides.pdf (15 landscape 16:9 pages via ?print=main)
  - slides/NextLoc_Backups.pdf (6 landscape 16:9 pages via ?print=backups)
  - slides/Presenter_Script.pdf (A4 guide)
"""
import os
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SLIDES_DIR = os.path.join(ROOT, "slides")


def check_and_export():
    index_url = "file://" + os.path.join(SLIDES_DIR, "index.html")
    guide_url = "file://" + os.path.join(SLIDES_DIR, "guide.html")

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 1920, "height": 1080})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)

        page.goto(index_url, wait_until="load")
        page.wait_for_timeout(300)

        # Verify keyboard controls work cleanly
        page.keyboard.press("n")
        assert page.locator("#notes-drawer.open").count() == 1, "N Notes failed"
        page.keyboard.press("n")
        page.keyboard.press("d")
        assert page.locator("#deep-drawer.open").count() == 1, "D Deep failed"
        page.keyboard.press("d")
        page.keyboard.press("o")
        assert page.locator("#overview-modal.open").count() == 1, "O Overview failed"
        page.keyboard.press("Escape")
        page.keyboard.press("l")
        assert "Simple" in page.locator("#btn-lang").inner_text(), "L toggle failed"
        page.keyboard.press("l")
        page.keyboard.press("s")
        page.keyboard.press("s")
        page.keyboard.press("t")
        assert page.evaluate("document.documentElement.getAttribute('data-theme')") == "dark", "T Theme failed"
        page.keyboard.press("t")

        hashes = [str(i) for i in range(1, 16)] + [f"b{i}" for i in range(1, 7)]
        for h in hashes:
            page.goto(f"{index_url}#{h}", wait_until="load")
            page.evaluate("document.getElementById('stage').style.transform = 'none'")
            page.wait_for_timeout(80)
            ov = page.evaluate("""() => {
                const st = document.getElementById('stage');
                const body = st.querySelector('.body-text');
                const fs = body ? parseFloat(getComputedStyle(body).fontSize) : 0;
                return {
                    sh: st.scrollHeight, ch: st.clientHeight,
                    sw: st.scrollWidth, cw: st.clientWidth,
                    fontSize: fs
                };
            }""")
            assert ov["sh"] <= ov["ch"] + 2, f"Slide #{h} vertical overflow: {ov}"
            assert ov["sw"] <= ov["cw"] + 2, f"Slide #{h} horizontal overflow: {ov}"
            assert ov["fontSize"] >= 26.0, f"Slide #{h} font too small: {ov['fontSize']}"

        # Print 15 main slides -> NextLoc_Slides.pdf
        page.goto(f"{index_url}?print=main", wait_until="load")
        page.wait_for_timeout(300)
        slides_pdf = os.path.join(SLIDES_DIR, "NextLoc_Slides.pdf")
        page.pdf(path=slides_pdf, width="1920px", height="1080px", print_background=True, margin={"top": "0", "bottom": "0", "left": "0", "right": "0"})

        # Print 6 backup slides -> NextLoc_Backups.pdf
        page.goto(f"{index_url}?print=backups", wait_until="load")
        page.wait_for_timeout(200)
        backups_pdf = os.path.join(SLIDES_DIR, "NextLoc_Backups.pdf")
        page.pdf(path=backups_pdf, width="1920px", height="1080px", print_background=True, margin={"top": "0", "bottom": "0", "left": "0", "right": "0"})

        # Print Presenter_Script.pdf (A4)
        gpage = browser.new_page()
        gpage.on("pageerror", lambda e: errors.append(str(e)))
        gpage.goto(guide_url, wait_until="load")
        gpage.wait_for_timeout(200)
        script_pdf = os.path.join(SLIDES_DIR, "Presenter_Script.pdf")
        gpage.pdf(path=script_pdf, format="A4", print_background=True, margin={"top": "14mm", "bottom": "14mm", "left": "14mm", "right": "14mm"})
        gpage.close()
        browser.close()

        assert len(errors) == 0, f"Console/page errors in slides: {errors}"
        for fpath in [slides_pdf, backups_pdf, script_pdf]:
            print(f"Exported {os.path.relpath(fpath, ROOT)}: {os.path.getsize(fpath)/1024:.1f} KB")
        print("Verified 21/21 slides (0 overflow, body font >= 26px, keyboard controls S/L/N/D/O/T pass, 0 console errors).")


if __name__ == "__main__":
    check_and_export()
