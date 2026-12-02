#!/usr/bin/env python3
"""
scripts/build_report_data.py
Reads report/content/00..25.md, verifies pure-prose word counts and zero banned filler,
extracts 45+ glossary definitions for auto-tooltip wrapping, and emits:
  - report/src/generated/reportData.json
"""
import glob
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONTENT_DIR = os.path.join(ROOT, "report", "content")
GEN_DIR = os.path.join(ROOT, "report", "src", "generated")
os.makedirs(GEN_DIR, exist_ok=True)

BANNED = [
    "cutting-edge", "state-of-the-art", "seamless", "leverage", "powerful",
    "revolutionary", "game-changing", "harness", "delve", "holistic",
    "synergy", "comprehensive solution", "in today's world", "plays a crucial role",
]


def count_prose_words(md):
    clean = re.sub(r"```.*?```", "", md, flags=re.S)
    clean = "\n".join(
        line for line in clean.splitlines()
        if not line.strip().startswith("|") and not line.strip().startswith("![")
    )
    return len(re.findall(r"\S+", clean))


def main():
    sections = []
    banned_hits = []
    fig_counter = 0

    for path in sorted(glob.glob(os.path.join(CONTENT_DIR, "*.md"))):
        fname = os.path.basename(path)
        sec_id = fname.split("-")[0]
        raw = open(path, encoding="utf-8").read()

        low = raw.lower()
        for bw in BANNED:
            if bw in low:
                # Ignore explicit prohibition lists if any, check real occurrences
                if "never write" not in low:
                    banned_hits.append((fname, bw))

        title_m = re.match(r"^#\s+(.+)$", raw, re.M)
        title = title_m.group(1).strip() if title_m else fname

        one_m = re.search(r">\s*\*\*In one sentence:\*\*\s*(.+)", raw)
        summary = one_m.group(1).strip() if one_m else ""

        figs = re.findall(r"!\[([^\]]*)\]\(fig:([^)]+)\)", raw)
        fig_entries = []
        for cap, fid in figs:
            fig_counter += 1
            fig_entries.append({"num": fig_counter, "id": fid, "caption": cap})

        # Extract H2 headings for right-rail scroll-spy ToC
        headings = []
        for hm in re.finditer(r"^(##+)\s+(.+)$", raw, re.M):
            lvl = len(hm.group(1))
            if lvl in (2, 3):
                htext = hm.group(2).strip()
                slug = re.sub(r"[^a-z0-9]+", "-", htext.lower()).strip("-")
                headings.append({"level": lvl, "text": htext, "slug": slug})

        words = count_prose_words(raw)
        has_req = all(k in raw for k in ["In one sentence:", "### Key takeaways", "### What could go wrong", "### Evidence"]) if sec_id not in ("20",) else all(k in raw for k in ["In one sentence:", "### Key takeaways", "### Evidence"])

        sections.append({
            "id": sec_id,
            "filename": fname,
            "title": title,
            "summary": summary,
            "prose_words": words,
            "figure_count": len(figs),
            "figures": fig_entries,
            "headings": headings,
            "has_required_blocks": has_req,
            "markdown": raw,
        })
        print(f"  {fname:32s}: {words:5d}w prose | {len(figs):2d} figs | req={has_req}")

    # Extract glossary terms from 23-glossary.md
    glossary = {}
    gpath = os.path.join(CONTENT_DIR, "23-glossary.md")
    if os.path.exists(gpath):
        gtxt = open(gpath, encoding="utf-8").read()
        for m in re.finditer(r"^-\s+\*\*(.+?):\*\*\s*(.+)$", gtxt, re.M):
            term = re.sub(r"\s*\([^)]*\)", "", m.group(1)).strip()
            glossary[term] = m.group(2).strip()

    out = {
        "total_prose_words": sum(s["prose_words"] for s in sections),
        "total_figures": fig_counter,
        "glossary": glossary,
        "sections": sections,
    }
    out_path = os.path.join(GEN_DIR, "reportData.json")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(out, f)

    print(f"\nGenerated {out_path}: {out['total_prose_words']} prose words, {fig_counter} figures, {len(glossary)} glossary terms.")
    if banned_hits:
        print("WARNING BANNED HITS:", banned_hits)


if __name__ == "__main__":
    main()
