---
id: report-slides-ops
title: Technical Report App, Slides & Operations Scripts
sidebar_position: 11
---

# 11 — Technical Report App, Slides & Operations Scripts

## Interactive Technical Report (`report/`)

The `report/` directory is a standalone **Vue 3 + Vite** documentation application configured with `vite-plugin-singlefile` ([report/vite.config.js](../../report/vite.config.js)) to bundle a self-contained HTML artifact (`NextLoc_Report.html`) and PDF export (`NextLoc_Report.pdf`).

- **Content & Data Inputs:**
  - `report/content/00-cover-tldr.md` through `25-appendices.md` (26 markdown sections)
  - `report/src/data/a01_dataset_profile.json` through `a12_model_facts.json` + `summary.json` + `screenshots_meta.json`
  - `report/src/assets/screenshots/*.webp` (14 UI screenshots captured by [capture_screenshots.py](../../scripts/capture_screenshots.py))
- **Build & Export Commands:**
  - Rebuild `report/src/generated/reportData.json`: `backend/.venv/bin/python scripts/build_report_data.py`
  - Run local dev server (`:5180`): `cd report && npm install && npm run dev`
  - Build single-file bundle: `cd report && npm run build`
  - Export PDF: `backend/.venv/bin/python scripts/export_report_pdf.py`

## Offline Presentation Deck (`slides/`)

[scripts/build_slides.py](../../scripts/build_slides.py) and [scripts/export_slides_pdfs.py](../../scripts/export_slides_pdfs.py) generate an offline 15-main + 6-backup HTML slide deck ([slides/index.html](../../slides/index.html)), speaker guide ([slides/guide.html](../../slides/guide.html)), metadata JSON ([slides/slides_data.json](../../slides/slides_data.json)), and PDF exports (`NextLoc_Slides.pdf`, `NextLoc_Backups.pdf`, `Presenter_Script.pdf`).

> **Note:** Slide 1 currently contains template metadata placeholders (`Course / Track`, `Team`) and `report/src/App.vue` links to `localhost:5181`; externalizing both into config is tracked in [#23](https://github.com/AVISHJAIN9/next-location-prediction/issues/23).

## Database & Operational Scripts (`scripts/`)

| Script | Responsibility |
| :--- | :--- |
| [seed_db.py](../../scripts/seed_db.py) | Seeds 40 Bengaluru venues, 5 demo personas, check-ins, metrics & feedback |
| [import_foursquare_subset.py](../../scripts/import_foursquare_subset.py) | Imports Foursquare TSMC2014 NYC/TKY subsets from `data/raw/` |
| [data_pipeline.py](../../scripts/data_pipeline.py) | Cleans check-ins, builds 24h sessions & 80/10/10 splits, compiles `FeatureStore`, exports Kaggle bundle |
| [db_maintenance.py](../../scripts/db_maintenance.py) & [db_backup.py](../../scripts/db_backup.py) | Online SQLite backup, old prediction retention pruning, anonymized CSV snapshot |
| [feature_probe.py](../../scripts/feature_probe.py) & [feature_probe_v2.py](../../scripts/feature_probe_v2.py) | Tree-dump verification of XGBoost split thresholds and units |
| [prepare_and_validate_checkins.py](../../scripts/prepare_and_validate_checkins.py) | SHA-256 dataset manifest and schema validation |

Next: [12 — Contributing, Known Limitations & Roadmap](12-contributing-limitations-roadmap.md)
