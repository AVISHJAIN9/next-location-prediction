#!/usr/bin/env python3
"""
scripts/build_slides.py
Generates self-contained:
  - slides/index.html (15 main slides + 6 backup slides, vanilla JS, offline)
  - slides/guide.html (presenter guide, cheat sheet, 10-min & 5-min timing plans)
  - slides/NextLoc_Slides.pdf (15 pages 16:9)
  - slides/NextLoc_Backups.pdf (6 pages 16:9)
  - slides/Presenter_Script.pdf (A4)
  - slides/slides_data.json (structured metadata for Vue report #/presentation & quality gates)
"""
import base64
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SLIDES_DIR = os.path.join(ROOT, "slides")
SCREENSHOTS_DIR = os.path.join(ROOT, "report", "src", "assets", "screenshots")
os.makedirs(SLIDES_DIR, exist_ok=True)


def b64_webp(filename):
    path = os.path.join(SCREENSHOTS_DIR, filename)
    with open(path, "rb") as f:
        data = base64.b64encode(f.read()).decode("ascii")
    return f"data:image/webp;base64,{data}"


def strip_html(s):
    return re.sub(r"<[^>]+>", " ", s).replace("&rarr;", "->").replace("&mdash;", "-")


def wc(s):
    return len(re.findall(r"\S+", strip_html(s)))


IMG_PREDICT = b64_webp("predict_nyc.webp")
IMG_MAP = b64_webp("map_nyc.webp")
IMG_INSIGHTS = b64_webp("insights.webp")
IMG_DASH = b64_webp("dashboard_benchmarks.webp")

# Load analysis JSONs for verified numbers
with open(os.path.join(ROOT, "report", "src", "data", "a04_acck_curves.json")) as f:
    A04 = json.load(f)
with open(os.path.join(ROOT, "report", "src", "data", "a06_calibration.json")) as f:
    A06 = json.load(f)

MAIN_SLIDES = [
    {
        "num": 1,
        "id": "1",
        "kind": "main",
        "timing_sec": 35,
        "timing_5m_sec": 25,
        "skip_5m": False,
        "report_hash": "#/s/00",
        "title": "NextLoc predicts your next venue across NYC and Tokyo in under 17 ms",
        "badge": "measured by us",
        "simple_caption": "Three complementary models combine past visits and local context to suggest your next destination.",
        "tech_caption": "Hybrid convex ensemble [0.2 XGBoost + 0.2 LocationGRU + 0.6 Markov+User] over 600 POIs, p50=16.60 ms.",
        "visual_html": """
        <div class="hero-grid">
          <svg viewBox="0 0 900 420" class="slide-svg" role="img" aria-label="Five-stop urban trajectory">
            <path d="M90,320 C220,120 340,340 460,180 C560,60 690,260 800,110" fill="none" stroke="#42b883" stroke-width="6" stroke-dasharray="12 8" class="anim-path"/>
            <g class="step-item" data-step="1"><circle cx="90" cy="320" r="22" fill="#35495e"/><text x="90" y="328" text-anchor="middle" fill="#fff" font-size="22" font-weight="700">1</text></g>
            <g class="step-item" data-step="2"><circle cx="275" cy="215" r="22" fill="#35495e"/><text x="275" y="223" text-anchor="middle" fill="#fff" font-size="22" font-weight="700">2</text></g>
            <g class="step-item" data-step="3"><circle cx="460" cy="180" r="22" fill="#35495e"/><text x="460" y="188" text-anchor="middle" fill="#fff" font-size="22" font-weight="700">3</text></g>
            <g class="step-item" data-step="4"><circle cx="640" cy="185" r="22" fill="#35495e"/><text x="640" y="193" text-anchor="middle" fill="#fff" font-size="22" font-weight="700">4</text></g>
            <g class="step-item" data-step="5"><circle cx="800" cy="110" r="28" fill="#42b883"/><text x="800" y="119" text-anchor="middle" fill="#0f172a" font-size="24" font-weight="800">5?</text></g>
          </svg>
          <div class="hero-meta">
            <div class="stat-pill"><span class="count-up" data-target="69.28" data-suffix="%">69.28%</span> Acc@5 <small>[measured by us]</small></div>
            <div class="stat-pill"><span class="count-up" data-target="16.60" data-suffix=" ms">16.60 ms</span> p50 latency</div>
            <p class="fill-in">Course / Track: [Enter Course Name] · Team: [Fill Team Names] · Demo: 2026</p>
          </div>
        </div>""",
        "body_html": "<p>If your map app opened before lunch, could it already know your destination? NextLoc forecasts top-5 next venues locally with SQLite, FastAPI, XGBoost, and PyTorch GRU.</p>",
        "script": (
            "If you open a map app at noon on a Tuesday, it usually waits for you to type an address. "
            "Could the system infer where you are headed before you search? Good morning, everyone. Today I am "
            "presenting NextLoc, a complete localhost spatial intelligence platform built with FastAPI, SQLite, React, "
            "and a three-way machine learning ensemble. Evaluated across 24,444 held-out chronological check-ins in New York "
            "and Tokyo, NextLoc places the true next venue inside its top five recommendations 69.28% of the time—measured "
            "directly by us through the same code path serving live HTTP traffic—and achieves 79.01% Acc@10 and 0.5118 Mean "
            "Reciprocal Rank. Every model component executes locally on CPU in a median latency of 16.60 milliseconds without "
            "on-demand explanations, with zero external cloud APIs. Over the next slides, we walk through the exact 231,796-row "
            "dataset reconstruction, our leak-free chronological split, how tabular trees, a recurrent GRU, and Markov habits "
            "combine cleanly, where accuracy breaks on unseen places, and finally a quick live demonstration."
        ),
        "shows": "Animated 5-stop trajectory SVG terminating at pin 5, headline 69.28% Acc@5 and 16.60 ms badges, and course/team placeholder fields.",
        "why_matters": "Establishes the empirical hook, concrete performance numbers, and local execution scope in under 35 seconds.",
        "qas": [
            ("Why run everything locally instead of deploying to the cloud?", "Local execution via FastAPI and SQLite WAL ensures zero network latency, zero cost, and full data privacy while reproducing 16.60 ms inference."),
            ("Are those numbers from a notebook or the live app?", "Measured directly by us via scripts/verify_model_accuracy.py through the exact build_features and ensemble path used by POST /predict."),
        ],
        "deep_dive": "Artifacts reside in ml_models/artifacts/v3_ensemble/ (`xgb_model.ubj`, `gru_model.pt`, `markov_user_tables.npz`) pre-warmed at FastAPI startup in 417.29 ms.",
        "demo_cue": "Confirm http://localhost:5173, :5180, and :5181 tabs are open cleanly before advancing.",
    },
    {
        "num": 2,
        "id": "2",
        "kind": "main",
        "timing_sec": 35,
        "timing_5m_sec": 0,
        "skip_5m": True,
        "report_hash": "#/s/01",
        "title": "Predicting one destination out of 600 candidates beats a 0.17% random guess",
        "badge": "measured by us",
        "simple_caption": "Even choosing blindly gives a 1-in-600 chance, while real habits make top-5 prediction useful.",
        "tech_caption": "600-way multi-class ranking over top-300 NYC + top-300 TKY venues (`place_index.json`), random Acc@1 = 0.17%.",
        "visual_html": """
        <div class="split-vis">
          <div class="dot-matrix step-item" data-step="1">
            <div class="grid-600-visual"></div>
            <div class="stat-pill">Random baseline Acc@1: <strong>0.17%</strong> (1 / 600)</div>
          </div>
          <div class="chip-stack step-item" data-step="2">
            <div class="uc-chip">Use Case: Smart Commute Auto-Suggest</div>
            <div class="uc-chip">Use Case: Pre-Fetching Nearby POI Cards</div>
            <div class="uc-chip">Use Case: Urban Corridor Planning Analytics</div>
          </div>
        </div>""",
        "body_html": "<p>Random chance scores 0.17% at rank 1 and 0.83% at rank 5 across 600 curated New York and Tokyo candidate venues.</p>",
        "script": (
            "To frame the difficulty of this task, look at the candidate grid on the left representing 600 discrete venues—300 in "
            "New York City and 300 in Tokyo. If a naive system guesses uniformly at random among those 600 destinations, it lands "
            "on the right venue just 0.17% of the time at rank 1, or 0.83% within top five guesses. NextLoc raises that from 0.17% "
            "to 36.56% Acc@1 and 69.28% Acc@5, an improvement of more than 200 times over chance at rank 1. In practical applications, "
            "these probability rankings serve three clear use cases shown on the right: smart commute auto-suggestion in mobile maps, "
            "predictive pre-caching of local venue details before a user arrives, and aggregate urban transit corridor analytics. "
            "Crucially, we enforce a strict closed-set boundary: predictions cover only these 600 Foursquare POIs, whereas users "
            "outside NYC and Tokyo trigger explicit cold-start fallback rankings. Let us now see why ranking discrete places beats predicting raw GPS coordinates."
        ),
        "shows": "Visual 600-dot candidate space vs 1/600 odds badge and three explicitly labelled application use cases.",
        "why_matters": "Calibrates audience intuition for multi-class difficulty and sets honest 600-place boundaries early (Truth Rule T5).",
        "qas": [
            ("Why limit predictions to 600 venues instead of open-world search?", "Multi-class tree boosting with 58 rounds builds 600 trees per round (34,800 trees); open-world scaling requires a two-stage H3 retriever."),
            ("Are the three use cases backed by user studies?", "No, as required by T1 and T3, they are framed strictly as design use cases, without fabricated user statistics."),
        ],
        "deep_dive": "Closed-set indices load from `ml_models/artifacts/v3_ensemble/place_index.json` (`place_to_idx` length 600).",
        "demo_cue": "",
    },
    {
        "num": 3,
        "id": "3",
        "kind": "main",
        "timing_sec": 40,
        "timing_5m_sec": 30,
        "skip_5m": False,
        "report_hash": "#/s/01",
        "title": "We rank discrete places because averaged coordinates land between real buildings",
        "badge": "measured by us",
        "simple_caption": "Predicting an exact lat/lon point averages two stations into empty water or streets.",
        "tech_caption": "Real trace NYC_1000: softmax ranking scores Train Station #23 (46.1%) at Rank 1, avoiding centroid artifacts.",
        "visual_html": """
        <div class="compare-boxes">
          <div class="bad-box step-item" data-step="1">
            <h4>GPS Regression Trap</h4>
            <p>Mean of Midtown (40.75°N) & Jamaica (40.70°N) drops near Queens Expressway—neither venue!</p>
          </div>
          <div class="good-box step-item" data-step="2">
            <h4>NextLoc Ranked Output (NYC_1000)</h4>
            <p>#1 Train Station #23: <strong>46.1%</strong> (True)</p>
            <p>#2 Train Station #76: <strong>39.5%</strong></p>
            <p>#3 Stadium (NYC) #4: <strong>2.0%</strong></p>
          </div>
        </div>""",
        "body_html": "<p>Real trace NYC_1000 alternates between two stations; coordinate regression predicts the empty midpoint while softmax ranks Station #23 first at 46.1%.</p>",
        "script": (
            "A common first instinct in location forecasting is regression—training a model to output continuous latitude and "
            "longitude coordinates. Why does coordinate regression fail on real urban data? Look at an actual test user in our dataset, "
            "NYC_1000, taken directly from our worked-example trace. Across ten recent check-ins, NYC_1000 commutes back and forth "
            "between Train Station #76 in Queens and Train Station #23 in Midtown Manhattan. If a regression loss minimizes squared "
            "Euclidean error between two equally likely endpoints, it predicts the spatial midpoint somewhere over highway interchanges "
            "where neither station actually stands. Instead, NextLoc treats prediction as discrete multi-class ranking evaluated by "
            "Acc@K and Mean Reciprocal Rank. On this exact step, NextLoc scores Train Station #23 at Rank 1 with 46.1% probability "
            "and keeps the alternate station close at #2 with 39.5%, matching ground truth cleanly. Next, let us look at how those "
            "231,796 curated check-ins were reconstructed from raw Foursquare logs."
        ),
        "shows": "Side-by-side failure of coordinate averaging vs real NYC_1000 Top-3 softmax probabilities from a10_case_studies.json.",
        "why_matters": "Explains the core mathematical formulation choice (ranking vs coordinate regression) using an actual trace.",
        "qas": [
            ("How is Mean Reciprocal Rank (MRR) calculated?", "MRR averages 1/rank of the ground-truth venue across all 24,444 test queries; NextLoc reaches 0.5118 MRR."),
            ("Could spatial loss help break ties?", "Yes, as future work, two-stage H3 retrieval pairs continuous distance scoring with discrete candidate re-ranking."),
        ],
        "deep_dive": "Full worked trace saved in `report/src/data/a11_worked_examples.json` (`NYC_1000` steps 1–10 and feature vector).",
        "demo_cue": "",
    },
    {
        "num": 4,
        "id": "4",
        "kind": "main",
        "timing_sec": 40,
        "timing_5m_sec": 35,
        "skip_5m": False,
        "report_hash": "#/s/02",
        "title": "231,796 check-ins from 2,682 people in New York and Tokyo passed exact curation",
        "badge": "measured by us",
        "simple_caption": "Filtering 801,131 raw Foursquare check-ins to top venues left clean multi-city data.",
        "tech_caption": "Foursquare TSMC2014: 227,428 NYC + 573,703 TKY raw -> 35,577 NYC (651 users) + 196,219 TKY (2,031 users).",
        "visual_html": """
        <div class="funnel-bars">
          <div class="bar-row step-item" data-step="1"><span>Raw Foursquare Corpus</span><div class="bar-track"><div class="bar-fill w100">801,131 check-ins</div></div></div>
          <div class="bar-row step-item" data-step="2"><span>Filter 600 POIs + 2,682 Users</span><div class="bar-track"><div class="bar-fill w30">231,796 curated (28.9%)</div></div></div>
          <div class="bar-row step-item" data-step="3"><span>NYC (300 POIs · 651 users)</span><div class="bar-track"><div class="bar-fill w15 accent">35,577 (15.4%)</div></div></div>
          <div class="bar-row step-item" data-step="4"><span>Tokyo (300 POIs · 2,031 users)</span><div class="bar-track"><div class="bar-fill w24">196,219 (84.6%)</div></div></div>
        </div>""",
        "body_html": "<p>City prefixes NYC_ and TKY_ prevent numeric ID collisions across the April 2012 to February 2013 corpus.</p>",
        "script": (
            "Our empirical foundation starts from 801,131 raw public Foursquare TSMC2014 check-ins spanning April 2012 through February "
            "2013—specifically 227,428 rows from New York City and 573,703 rows from Tokyo, validated locally with Latin-1 parsing. "
            "Filtering strictly to the 600 whitelisted venues—300 in each city—and 2,682 indexed users yields exactly 231,796 curated "
            "check-ins in our SQLite database. During database reconstruction, we resolved a subtle identity trap: Foursquare reuses raw "
            "numeric IDs between cities, so user 10 existed independently in both New York and Tokyo. Our import script prefixes city "
            "codes onto every account—creating NYC_10 and TKY_1—matching all 2,682 entries in place_index.json cleanly. Notice also the "
            "imbalance shown in the lower bars: although both cities have 300 venues, Tokyo accounts for 84.6% of check-ins (196,219 rows) "
            "Due to concentrated commuter rail stations, Tokyo accounts for 84.6% of check-ins (196,219 rows across 2,031 active users), "
            "compared to 15.4% (35,577 rows across 651 users) for New York City. Keep that city imbalance in mind when comparing global "
            "metrics against per-city cuts. Next, let us examine how we partitioned each timeline sequentially without any future leakage."
        ),
        "shows": "Four-step data funnel from 801,131 raw Foursquare rows down to 231,796 curated rows and exact NYC/Tokyo split.",
        "why_matters": "Proves genuine data provenance and warns about the 84.6% Tokyo volume skew affecting aggregate metrics.",
        "qas": [
            ("Did you remove consecutive duplicate check-ins at the same venue?", "No; matching the original split required preserving repeats cleanly (24.33% of test checks repeat the current venue)."),
            ("How long was the span of the Foursquare data?", "UTC timestamps span 2012-04-03 through 2013-02-16 (~10.5 months across 70 active venue categories)."),
        ],
        "deep_dive": "Import logic in `scripts/import_foursquare_subset.py` reproduces exact DB counts with zero error against `place_index.json`.",
        "demo_cue": "",
    },
    {
        "num": 5,
        "id": "5",
        "kind": "main",
        "timing_sec": 45,
        "timing_5m_sec": 35,
        "skip_5m": False,
        "report_hash": "#/s/02",
        "title": "We train strictly on past visits and test strictly on future visits",
        "badge": "measured by us",
        "simple_caption": "Each person's timeline cuts cleanly into 80% past training, 10% validation, and 10% future test.",
        "tech_caption": "Per-user chronological slicing: 2,682 seed + 181,666 train + 23,004 val + 24,444 test (train-only feature_store assert).",
        "visual_html": """
        <div class="timeline-viz">
          <div class="tl-track step-item" data-step="1">
            <span class="tl-seg seed">Seed<br>2,682</span>
            <span class="tl-seg train">Train (80%)<br>181,666</span>
            <span class="tl-seg val">Val (10%)<br>23,004</span>
            <span class="tl-seg test">Test (10%)<br>24,444</span>
          </div>
          <div class="leak-warn step-item" data-step="2">
            <strong>Leakage Trap Rejected:</strong> Random splits or unsplit user stats leak future targets (-6.51 pp Acc@1 skew!). Guarded by runtime SQL <code>assert split='train'</code> on 12,665 feature_store rows.
          </div>
        </div>""",
        "body_html": "<p>Runtime assertions and unit tests guarantee val and test rows never touch the 12,665-row feature store.</p>",
        "script": (
            "Random train-test splits break mobility evaluation because Wednesday check-ins accidentally leak Tuesday and Thursday context. "
            "NextLoc slices every single user's chronological history forward in time: each user's earliest visit forms a seed anchor "
            "—totaling 2,682 seeds—and the remaining 229,114 transitions split per user by floor truncation into 80% train (181,666 rows), "
            "10% validation (23,004 rows), and 10% test (24,444 rows). Why enforce this so strictly? As documented inside our forensic "
            "feature builder, computing aggregate user stats like user_top_place across the whole timeline instead of training alone creates "
            "a false signal shift that drops solo XGBoost Acc@1 by 6.51 percentage points! To lock down safety in code, our SQLite feature "
            "store holds 12,665 entries built with a hard runtime assertion requiring split equals train, backed by an automated pytest that "
            "inserts a synthetic validation check-in and verifies venue popularity counts stay unchanged. Next, let us look at what exploratory "
            "analysis inside these splits reveals about human predictability."
        ),
        "shows": "Chronological timeline bar with exact row counts (2,682 / 181,666 / 23,004 / 24,444) and concrete -6.51 pp leakage penalty.",
        "why_matters": "Directly answers faculty skepticism around data leakage and random-split inflation.",
        "qas": [
            ("Why doesn't 80% of 229,114 equal test x 8?", "Floor truncation per user assigns remainder transitions to the tail test split, reproducing exact counts: 181,666 / 23,004 / 24,444."),
            ("What does the validation split do if weights are pre-trained?", "We sweep a 66-point weight grid exclusively on validation (23,004 rows) and never tune hyperparameters on the 24,444 test split."),
        ],
        "deep_dive": "Tested via `backend/tests/test_feature_store_leakage.py` and `ml_models/features_v3.py` docstring forensic trace.",
        "demo_cue": "",
    },
    {
        "num": 6,
        "id": "6",
        "kind": "main",
        "timing_sec": 40,
        "timing_5m_sec": 0,
        "skip_5m": True,
        "report_hash": "#/s/03",
        "title": "Users return to known places 82.81% of the time, explaining strong history baselines",
        "badge": "measured by us",
        "simple_caption": "Most check-ins revisit familiar commute stops; NYC weekends drop more than Tokyo weekends.",
        "tech_caption": "Test N=24,444: 24.33% immediate repeat, 59.61% prior revisit, 82.81% in-train oracle bound; weekend TKY 29.60% vs NYC 23.15%.",
        "visual_html": """
        <div class="eda-grid">
          <div class="stacked-wrap step-item" data-step="1">
            <h4>Test Novelty Mix (N=24,444)</h4>
            <div class="stacked-bar">
              <div style="width:24.33%" class="sb1">Same 24.3%</div>
              <div style="width:59.61%" class="sb2">Prior Revisit 59.6%</div>
              <div style="width:16.05%" class="sb3">New 16.1%</div>
            </div>
            <p class="mini-note">In-Train Oracle Ceiling: <strong>82.81%</strong> (20,242 / 24,444)</p>
          </div>
          <div class="city-hours step-item" data-step="2">
            <h4>Local-Time Rhythm Divergence</h4>
            <p>Weekend Share: <strong>Tokyo 29.60%</strong> vs <strong>NYC 23.15%</strong></p>
            <p>Transit Dominance: <strong>67.64%</strong> Train Station targets</p>
          </div>
        </div>""",
        "body_html": "<p>Four in five future visits repeat training venues, setting an 82.81% ceiling for any pure-history memorizer.</p>",
        "script": (
            "Exploratory analysis over the 24,444 test transitions explains why human mobility behaves differently from cold item "
            "recommendation. As the top stacked bar shows, 24.33% of test steps stay at the exact same venue immediately, and another "
            "59.61% revisit another venue from earlier history. Specifically, 82.81% of test targets appeared inside the user's training "
            "split—meaning 82.81% is the hard oracle ceiling for any pure history-counting model! That explains why simple frequency "
            "heuristics already reach 65.12% Acc@5, while the remaining 16.05% brand-new visits demand transition or spatial context. "
            "Meanwhile, converting timestamps from UTC into local time via each check-in's timezone offset exposed real behavioral "
            "contrasts between our two cities: Tokyo logs 29.60% of check-ins on weekends compared to 23.15% in New York City, and "
            "67.64% of all test destinations sit in the Train Station category alone. Meanwhile, morning commute hours reach 41.00% "
            "Acc@1 while exploratory afternoons dip to 28.64%. With these empirical priors clear, let us inspect the 22 model signals."
        ),
        "shows": "Stacked revisit bar (`24.33%` same / `59.61%` revisit / `16.05%` brand-new), `82.81%` oracle ceiling, and local-time city differences.",
        "why_matters": "Provides honest empirical intuition for why `Markov+User` dominates top-5 candidate sets (Truth Rule T5).",
        "qas": [
            ("Why didn't Same (24.33%) + Revisit (59.61%) equal 82.81% exactly?", "82.81% checks strictly against train+seed only; Same+Revisit checks all history up through validation/prior test steps."),
            ("What happens if you use UTC instead of local time?", "Tokyo afternoon check-ins (15:00 JST) appear at 06:00 UTC morning, breaking commute bucket splits."),
        ],
        "deep_dive": "Computed directly from `report/src/data/a02_temporal_patterns.json` and `a03_revisit_analysis.json`.",
        "demo_cue": "",
    },
    {
        "num": 7,
        "id": "7",
        "kind": "main",
        "timing_sec": 40,
        "timing_5m_sec": 30,
        "skip_5m": False,
        "report_hash": "#/s/05",
        "title": "22 engineered signals describe each check-in moment from coordinates to user habits",
        "badge": "measured by us",
        "simple_caption": "Four signal groups feed XGBoost: where you are, local time, recent path speed, and long-term habits.",
        "tech_caption": "Exact 22-col `FEATURE_NAMES` vector (`ml_models/features_v3.py`): gain led by user_top_place (21.04), lon (14.39), lat (13.68).",
        "visual_html": """
        <div class="feat-layout">
          <div class="four-cards step-item" data-step="1">
            <div class="f-card"><h5>Where</h5><p>place (0..599), cat (0..72), lat, lon</p></div>
            <div class="f-card"><h5>Local Clock</h5><p>hour, sin/cos, dow, weekend, month, bucket</p></div>
            <div class="f-card"><h5>Trail & Motion</h5><p>prev_place_1..3 (-1 pad), min, km, km/h, 24h</p></div>
            <div class="f-card"><h5>User Habits (Train)</h5><p>total, unique, top_place, top_share</p></div>
          </div>
          <div class="gain-bars step-item" data-step="2">
            <div><span>user_top_place</span><strong class="g-bar" style="width:100%">21.04</strong></div>
            <div><span>lon / lat</span><strong class="g-bar" style="width:68%">14.39 / 13.68</strong></div>
            <div><span>user_total_visits</span><strong class="g-bar" style="width:49%">10.37</strong></div>
          </div>
        </div>""",
        "body_html": "<p>Tree-dump forensics verified minutes for elapsed time, km/h speed capped at 160, and alphabetical 73-slot category IDs.</p>",
        "script": (
            "Rather than guessing feature encodings after model loading, we extracted actual decision split thresholds directly from "
            "the 34,800-tree XGBoost booster to confirm all 22 input signals in ml_models/features_v3.py. Four clean feature groups "
            "capture each check-in moment: origin identity and coordinates (`place`, alphabetical `cat` across 73 slots, `lat`, `lon`); "
            "cyclical and discrete local time (`hour`, `hour_sin/cos`, weekday, weekend flag, month, and four local time buckets); recent "
            "kinematics (`prev_place_1` through `3` padded at `-1`, elapsed minutes `time_since_last`, Haversine distance in km, speed "
            "capped at 160 km/h, and inclusive 24-hour rolling check-ins); plus train-only personal priors (`user_total_visits`, unique "
            "places, top venue, and concentration share). Below, tree gain ranks show why spatial coordinates and habits dominate: "
            "user_top_place leads cleanly at 21.04 gain, followed by longitude at 14.39, latitude at 13.68, and user_total_visits "
            "at 10.37, while origin category adds 6.22. Crucially, unlike those 22 tabular features, LocationGRU reads 10 sequence "
            "steps directly. Next, let us look at all five model architectures built on these signals."
        ),
        "shows": "Four structured feature cards detailing all 22 `FEATURE_NAMES` plus real XGBoost split gain bars from a07.",
        "why_matters": "Highlights forensic feature alignment—preventing subtle UTC, hour/min, and padding mismatches.",
        "qas": [
            ("Why do GRU inputs differ from these 22 columns?", "LocationGRU takes only the last 10 sequence triples (place, hour, dow) padded with 600, 24, and 7—no continuous lags or user stats."),
            ("Why does visits_last_24h always stay >= 1?", "Tree split inspection showed splits starting at 2 with zero splits below 1, proving the current visit is counted."),
        ],
        "deep_dive": "All 22 columns verified in `ml_models/features_v3.py` alongside `30`-key `FeatureBuilderResult.context_features`.",
        "demo_cue": "",
    },
    {
        "num": 8,
        "id": "8",
        "kind": "main",
        "timing_sec": 40,
        "timing_5m_sec": 0,
        "skip_5m": True,
        "report_hash": "#/s/06",
        "title": "Five model families step from personal frequency tables up to boosted trees and GRUs",
        "badge": "measured by us",
        "simple_caption": "Simple count baselines capture habits cleanly, while trees and sequence networks model context.",
        "tech_caption": "MostFrequent -> Markov-1 (600x600) -> Markov+User (0.4/0.6) -> XGBoost (34,800 trees, 75.6MB) -> GRU (200,040 params).",
        "visual_html": """
        <div class="ladder-5">
          <div class="lad-step step-item" data-step="1"><strong>1. MostFrequent</strong><span>Per-user train counts · 65.1% Acc@5</span></div>
          <div class="lad-step step-item" data-step="2"><strong>2. Markov-1</strong><span>600x600 P(next|curr) matrix · 51.2% Acc@5</span></div>
          <div class="lad-step step-item" data-step="3"><strong>3. Markov+User</strong><span>0.4 Trans + 0.6 User (1.07 MB .npz) · 68.2%</span></div>
          <div class="lad-step step-item" data-step="4"><strong>4. XGBoost</strong><span>58 rounds x 600 classes = 34,800 trees (75.6 MB) · 35.0% Acc@1</span></div>
          <div class="lad-step step-item" data-step="5"><strong>5. LocationGRU</strong><span>64+16+8 emb -> GRU(128) · 200,040 params (0.8 MB) · 64.3%</span></div>
        </div>""",
        "body_html": "<p>Solo XGBoost leads at Rank 1 (35.00%), while Markov+User leads candidate recall at Rank 5 (68.15%).</p>",
        "script": (
            "NextLoc compares five progressive model rungs stored cleanly in ml_models/artifacts/v3_ensemble/. At rung one, "
            "MostFrequent ranks each user's personal training counts, reaching 65.12% Acc@5 in constant time. Rung two, Markov-1, "
            "tracks global 600-by-600 transition probabilities P(next|current), scoring lower at 51.20% Acc@5 because citywide hubs "
            "drown out personal homes. Blending them at rung three—0.4 transition plus 0.6 user frequency inside a 1.07-megabyte NumPy "
            "archive—surges Markov+User to 68.15% Acc@5. Rung four scales up to 34,800 boosted trees inside a 75.6-megabyte XGBoost "
            "bundle, sharper at Rank 1 (35.00% Acc@1) because of nonlinear local clock and coordinate interactions, yet trailing personal "
            "history alone at Rank 5 (63.59% versus 68.15%). Rung five deploys a lightweight 200,040-parameter PyTorch LocationGRU "
            "embedding venue (dim 64), local hour (dim 16), and weekday (dim 8) across ten check-in steps into a 128-unit hidden state—"
            "hitting 64.28% Acc@5 and 73.46% Acc@10 in just half a millisecond. Let us see how fusing branches three, four, and five works."
        ),
        "shows": "Five-step progressive model ladder pairing algorithmic intuition with exact parameter counts and artifact sizes (A12).",
        "why_matters": "Shows students/reviewers why simple tabular/transition tables complement rather than get replaced by neural models.",
        "qas": [
            ("Why is xgb_model.ubj 75.6 MB for only 22 features?", "Multi-class softmax creates 600 independent trees per boosting round across 58 rounds = 34,800 total trees."),
            ("How many parameters does LocationGRU actually hold?", "Exactly 200,040 weights across 601x64 place, 25x16 hour, 8x8 dow embeddings, GRU(88->128), and Linear(128->600)."),
        ],
        "deep_dive": "Full layer tensor breakdown saved in `report/src/data/a12_model_facts.json` and `ml_models/ensemble_adapter.py`.",
        "demo_cue": "",
    },
    {
        "num": 9,
        "id": "9",
        "kind": "main",
        "timing_sec": 45,
        "timing_5m_sec": 35,
        "skip_5m": False,
        "report_hash": "#/s/06",
        "title": "Three branches vote with [0.2, 0.2, 0.6] weights, letting personal history steady context",
        "badge": "measured by us",
        "simple_caption": "Combining 20% XGBoost, 20% GRU, and 60% Markov+User stops one model's mistakes from dominating.",
        "tech_caption": "P_ens = 0.20*P_xgb + 0.20*P_gru + 0.60*(0.40*P_trans + 0.60*P_user); NYC_1000 lifts #23 to 46.1% Rank 1.",
        "visual_html": """
        <div class="blend-flow">
          <div class="branch step-item" data-step="1"><span>XGBoost × <strong>0.20</strong></span><small>35.00% Acc@1 · sharp context</small></div>
          <div class="branch step-item" data-step="2"><span>GRU × <strong>0.20</strong></span><small>64.28% Acc@5 · 10-step rhythm</small></div>
          <div class="branch step-item" data-step="3"><span>Markov+User × <strong>0.60</strong></span><small>68.15% Acc@5 · 0.4T + 0.6U</small></div>
          <div class="sum-box step-item" data-step="4">
            <strong>Final Convex Blend:</strong><br>Val Acc@5 = <strong>0.6990</strong> (vs max grid 0.6991 at 0.2/0.3/0.5)
          </div>
        </div>""",
        "body_html": "<p>Validation sensitivity analysis across 66 triples confirms delivered [0.2, 0.2, 0.6] weights sit on a flat plateau (0.7931 Val Acc@10).</p>",
        "script": (
            "How do those three predictors actually vote at runtime? NextLoc takes a clean convex linear blend over the 600-class "
            "probability distributions: 0.20 times XGBoost, plus 0.20 times LocationGRU, plus 0.60 times Markov+User—where Markov+User "
            "itself blends 0.40 global transition probability and 0.60 personal visit history. Checking every triple across a 66-point "
            "simplex grid on the 23,004-row validation split proved that delivered weights 0.2, 0.2, and 0.6 are not brittle—they reach "
            "0.6990 validation Acc@5 versus 0.6991 at the single best point (0.2, 0.3, 0.5), and actually hold the highest validation "
            "Acc@10 at 0.7931. Returning to user NYC_1000, both sequence periodicity in GRU and transition counts in Markov+User confirm "
            "Train Station #23 at Rank 1 with 46.1% ensemble certainty. Fixing an inverted blend direction on line 278 of "
            "ensemble_adapter.py during Phase 1 alignment proved essential to match saved notebook checkpoints within 0.03 percentage "
            "points without altering trained weights. Next, let us inspect all seven models side by side across our full test split."
        ),
        "shows": "Animated 3-branch linear weighting block diagram with validation sensitivity plateau metrics (A8).",
        "why_matters": "Demystifies ensemble combination weights mathematically and verifies no test-set overfitting occurred.",
        "qas": [
            ("Why didn't you retune the weights to 0.2/0.3/0.5?", "A 0.0001 Val Acc@5 gap is statistical noise; keeping delivered weights [0.2, 0.2, 0.6] ensures strict consistency with saved artifacts."),
            ("What bug did you fix at ensemble_adapter.py:278?", "Corrected inner Markov blending to 0.4 * transition + 0.6 * user_freq per model_meta.json, matching Markov+User test within 0.03 pp."),
        ],
        "deep_dive": "Full validation heatmap grid stored in `report/src/data/a08_weight_sensitivity.json` (`N=23,004`).",
        "demo_cue": "",
    },
    {
        "num": 10,
        "id": "10",
        "kind": "main",
        "timing_sec": 45,
        "timing_5m_sec": 40,
        "skip_5m": False,
        "report_hash": "#/s/08",
        "title": "The ensemble hits 69.28% Acc@5 and 79.01% Acc@10 across 24,444 held-out checks",
        "badge": "measured by us",
        "simple_caption": "Blending brings top-5 and top-10 candidate accuracy well ahead of any individual baseline.",
        "tech_caption": "Full N=24,444 measured via adapter: Acc@1 0.3656, Acc@5 0.6928 (+2.47 pp vs XGB+GRU), Acc@10 0.7901, MRR 0.5118.",
        "visual_html": """
        <table class="res-table">
          <thead><tr><th>Model (N=24,444)</th><th>Acc@1</th><th>Acc@5</th><th>Acc@10</th><th>MRR</th></tr></thead>
          <tbody>
            <tr><td>MostFrequent</td><td>0.3216</td><td>0.6512</td><td>0.7469</td><td>0.4665</td></tr>
            <tr><td>Markov-1</td><td>0.2653</td><td>0.5120</td><td>0.6134</td><td>0.3821</td></tr>
            <tr><td>Markov+User</td><td>0.3316</td><td>0.6815</td><td>0.7783</td><td>0.4869</td></tr>
            <tr><td>XGBoost</td><td>0.3500</td><td>0.6359</td><td>0.7277</td><td>0.4820</td></tr>
            <tr><td>GRU</td><td>0.3436</td><td>0.6428</td><td>0.7346</td><td>0.4809</td></tr>
            <tr><td>Ens(XGB+GRU)</td><td class="best">0.3665</td><td>0.6681</td><td>0.7579</td><td>0.5032</td></tr>
            <tr class="hi"><td><strong>Final 3-Way Ens</strong></td><td>0.3656</td><td class="best">0.6928</td><td class="best">0.7901</td><td class="best">0.5118</td></tr>
          </tbody>
        </table>""",
        "body_html": "<p>Every model passes verification within 0.54 pp of notebook targets; ensemble lift shines most at Rank 5 and Rank 10.</p>",
        "script": (
            "Here are the complete evaluation results run by us over all 24,444 chronological test transitions, verifying every row "
            "against notebook checkpoints within less than 0.55 percentage points. Look closely at the honesty inside these seven "
            "rows, because three subtle findings stand out immediately. First, Markov+User is a strong baseline at 68.15% Acc@5, "
            "meaning solo XGBoost at 63.59% actually trails personal frequency counts beyond rank 1! Second, the two-model blend "
            "XGB+GRU hits 36.65% Acc@1—0.09 points higher than our Final 3-Way Ensemble at 36.56%. So why use the 3-way ensemble? "
            "Because adding Markov+User lifts Acc@5 by +2.47 percentage points to 69.28%, lifts Acc@10 by +3.22 points to 79.01%, "
            "lifts Acc@20 to 85.78%, and raises Mean Reciprocal Rank to 0.5118! For real mobile recommendation carousels showing five "
            "or ten venue cards instead of a single pin, that recall gain delivers practical value far exceeding a 0.09-point trade at "
            "rank 1. Next, let us slice exactly where that ensemble accuracy succeeds and where it breaks down."
        ),
        "shows": "Full 7-model x 4-metric verified test table highlighting best values and honest rank-1 vs rank-5 behavior.",
        "why_matters": "Delivers headline quantitative evidence while strictly honoring Truth Rule T5 on marginal Acc@1 and XGBoost Acc@5 limits.",
        "qas": [
            ("How close are your measurements to the upstream training notebook?", "Within 0.02–0.54 pp across all 28 metric cells (Final notebook Acc@5 0.6935 vs our measured 0.6928)."),
            ("Why do Acc@20 numbers reach 85.78%?", "At K=20 out of 600, ensemble recall covers nearly all recurring train POIs plus frequent transitions."),
        ],
        "deep_dive": "Full K=1..20 curves exported in `report/src/data/a04_acck_curves.json`; gate logs in `docs/evidence/verify_model_accuracy.txt`.",
        "demo_cue": "",
    },
    {
        "num": 11,
        "id": "11",
        "kind": "main",
        "timing_sec": 45,
        "timing_5m_sec": 35,
        "skip_5m": False,
        "report_hash": "#/s/09",
        "title": "Accuracy peaks on commutes and collapses to 0.51% on brand-new exploration",
        "badge": "measured by us",
        "simple_caption": "Routines like Home and Train Stations predict cleanly; first-time visits remain nearly unguessable.",
        "tech_caption": "NYC 47.67% vs TKY 34.47% Acc@1; Same 73.86% vs New 0.51% (3,924 rows); Q4 75.09% Acc@5; ECE=0.0562 calibration.",
        "visual_html": """
        <div class="cuts-3">
          <div class="cut-card step-item" data-step="1"><h5>City & Quartile</h5><p>NYC: <strong>47.67%</strong> Acc@1<br>TKY: <strong>34.47%</strong> Acc@1<br>Q4 (&gt;80): <strong>75.09%</strong> Acc@5</p></div>
          <div class="cut-card step-item" data-step="2"><h5>Novelty Gap</h5><p>Same place: <strong>73.86%</strong><br>Revisit: <strong>31.05%</strong><br>Brand-new: <strong>0.51% Acc@1</strong></p></div>
          <div class="cut-card step-item" data-step="3"><h5>Calibration (ECE)</h5><p>ECE: <strong>0.0562</strong><br>Avg conf: <strong>31.0%</strong><br>Avg acc: <strong>36.6%</strong></p></div>
        </div>""",
        "body_html": "<p>High routine confidence (95.2% actual at 90-100% bin) pairs cleanly with honest 0.51% Acc@1 limits on unseen destinations.</p>",
        "script": (
            "Stratifying all 24,444 test predictions shows both why NextLoc works well and exactly where it fails. Across cities, "
            "New York achieves 47.67% Acc@1 and 78.30% Acc@5 versus 34.47% Acc@1 in denser Tokyo interchanges. Users with dense training "
            "histories—Quartile 4 above 80 visits—reach 75.09% Acc@5 compared to 47.17% in sparse Quartile 1. Look at the middle "
            "novelty card: when predicting an immediate repeat, accuracy hits 73.86% Acc@1 and 98.74% Acc@5; on past revisits, 74.42% "
            "Acc@5; yet across the 3,924 brand-new visits—16.05% of test queries—accuracy collapses to 0.51% Acc@1 and 5.56% Acc@5 "
            "because zero personalized history weights starve unvisited venues! Meanwhile, 10-bin reliability gives an Expected "
            "Calibration Error of 0.0562—mildly under-confident overall (31.00% mean predicted confidence vs 36.56% actual accuracy) "
            "because model blending softens sharp peaks, while 90%–100% bin predictions still hold at 95.24% accuracy. Let us now trace "
            "how a live prediction request traverses our localhost backend in under 17 milliseconds."
        ),
        "shows": "Three compact diagnostic cut cards (City/Quartile, Novelty Collapse, Calibration ECE=0.0562) over 24,444 rows.",
        "why_matters": "Surfaces critical failure boundaries (`0.51%` brand-new venues, dense vs sparse users) before examiners ask.",
        "qas": [
            ("Why is NYC Acc@1 higher by 13.20 pp than Tokyo?", "Curated NYC users hold smaller portfolios (25 median visits vs 62 in Tokyo), reducing competing station ambiguity."),
            ("Which categories predict best vs worst?", "Home (private) hits 77.46% Acc@1 and Gym 70.10%, while adjacent Electronics Stores score just 6.82% Acc@1."),
        ],
        "deep_dive": "All cuts and 10 calibration decile bins reside in `report/src/data/a05_error_analysis.json` & `a06_calibration.json`.",
        "demo_cue": "",
    },
    {
        "num": 12,
        "id": "12",
        "kind": "main",
        "timing_sec": 40,
        "timing_5m_sec": 25,
        "skip_5m": False,
        "report_hash": "#/s/11",
        "title": "One live /predict call clears five localhost hops in 16.60 ms p50 without SHAP",
        "badge": "measured by us",
        "simple_caption": "Pre-warmed in-memory models score requests locally without network lag; SHAP runs only when clicked.",
        "tech_caption": "100 warm runs: Feature 1.61ms + XGB 14.47ms + GRU 0.49ms + Markov 0.01ms = 16.60ms p50 (17.17ms p95); SHAP +209.37ms.",
        "visual_html": """
        <div class="hop-chain">
          <div class="hop step-item" data-step="1">React :5173<small>POST /predict</small></div><span class="arr">&rarr;</span>
          <div class="hop step-item" data-step="2">Feature Build<small>1.61 ms</small></div><span class="arr">&rarr;</span>
          <div class="hop step-item" data-step="3">XGBoost<small>14.47 ms</small></div><span class="arr">&rarr;</span>
          <div class="hop step-item" data-step="4">GRU + Markov<small>0.50 ms</small></div><span class="arr">&rarr;</span>
          <div class="hop step-item" data-step="5">SQLite WAL<small>16.60 ms p50</small></div>
        </div>
        <p class="mini-note">Cold load: 417.29 ms at boot · Peak RSS: 990.3 MB · On-demand SHAP: +209.37 ms p50 (total 225.96 ms).</p>""",
        "body_html": "<p>Offloading TreeSHAP (`209.37 ms`) to explicit on-demand inspection keeps interactive scoring well below our 300 ms SLA.</p>",
        "script": (
            "Tracing a live request across our local FastAPI and SQLite WAL architecture shows why latency stays predictable without cloud "
            "GPUs. At backend startup, uvicorn pre-warms XGBoost, LocationGRU, and the Markov archive in 417.29 milliseconds—about 990 "
            "megabytes peak RSS—so interactive requests pay zero disk-load penalty. When Prediction Studio fires POST /predict, hop one "
            "authenticates the HS256 JWT and checks SQLite WAL; hop two constructs all 22 tabular features and 10-step GRU sequences "
            "in 1.61 milliseconds median. Hop three executes all 34,800 XGBoost trees in 14.47 milliseconds, while hop four evaluates "
            "PyTorch GRU in 0.49 milliseconds and Markov+User lookup in 0.01 milliseconds. Combined end-to-end warm latency sits at "
            "16.60 milliseconds median and 17.17 milliseconds at the 95th percentile! When an inspector specifically requests TreeSHAP "
            "waterfall attributions, pred_contribs adds 209.37 milliseconds on demand—reaching 225.96 ms p50 total, safely inside our "
            "300-millisecond SLA budget while keeping batch requests ultra fast. Now let us view the live website screens powered cleanly by this pipeline."
        ),
        "shows": "Five-hop sequence chain annotated with exact measured component p50/p95 timings from a09_latency_breakdown.json.",
        "why_matters": "Proves architectural discipline: sub-20 ms standard serving and isolated on-demand cost for heavy SHAP trees.",
        "qas": [
            ("Why not precompute SHAP for every prediction?", "At 209.37 ms per call over 34,800 trees, SHAP would increase batch evaluation time more than 12x; keeping it opt-in preserves speed."),
            ("What happens if SQLite locks during writes?", "WAL mode paired with 30,000 ms busy_timeout prevents locks cleanly, backed by a controlled HTTP 503 DB_BUSY handler."),
        ],
        "deep_dive": "Measured in `scripts/build_analysis.py` over 100 warm iterations + backend middleware headers `X-Process-Time-Ms`.",
        "demo_cue": "",
    },
    {
        "num": 13,
        "id": "13",
        "kind": "main",
        "timing_sec": 75,
        "timing_5m_sec": 45,
        "skip_5m": False,
        "report_hash": "#/s/15",
        "title": "Four interactive views unite 3D predictions, trajectory replay, DNA charts, and telemetry",
        "badge": "measured by us",
        "simple_caption": "Real Playwright captures show predictions, map replay, circadian habits, and model benchmarks.",
        "tech_caption": "Annotated 1440x900@2x views: `/predict` (SHAP + What-If + Duel), `/map`, `/insights`, `/dashboard` (4 tabs).",
        "visual_html": f"""
        <div class="shot-quad">
          <figure class="step-item" data-step="1"><img src="{IMG_PREDICT}" alt="Prediction Studio"><figcaption>/predict: Ensemble & SHAP</figcaption></figure>
          <figure class="step-item" data-step="2"><img src="{IMG_MAP}" alt="History Map"><figcaption>/map: 3D Trajectory & Radar</figcaption></figure>
          <figure class="step-item" data-step="3"><img src="{IMG_INSIGHTS}" alt="Mobility DNA"><figcaption>/insights: 7x24 DNA & Flow</figcaption></figure>
          <figure class="step-item" data-step="4"><img src="{IMG_DASH}" alt="Dashboard"><figcaption>/dashboard: SLA & Drift</figcaption></figure>
        </div>""",
        "body_html": "<p>DEMO CUE: Switch to App tab (:5173), inspect NYC_10 top-5 pins & TreeSHAP waterfall, then test TKY_1 city anchoring.</p>",
        "script": (
            "These four live annotated Playwright captures show the working NextLoc product on localhost port 5173. Top left is Prediction "
            "Studio on /predict: clicking Run Inference scores Top-5 destinations in 3D via MapLibre GL and Deck.gl, toggles side-by-side "
            "Model Duel comparisons, runs Click-to-Teleport coordinate simulations, scrubs a 24-hour What-If clock, opens the SHAP "
            "Explainability Waterfall, and persists accuracy feedback to SQLite. Top right is History Map on /map: users search 600 POIs, "
            "trigger spatial Nearby Radar scans, submit manual check-ins, and scrub chronological paths. Bottom left is Mobility DNA on "
            "/insights: computing Shannon predictability gauges, 7-by-24 circadian heatmaps, and Markov transition ribbons client-side. "
            "Bottom right is Model Telemetry on /dashboard across four tabs: Benchmarks with A/B cohort controls, Live SLA Streams, Ops "
            "hot-swaps, and PSI drift monitoring. DEMO CUE: Right now I would switch to Tab 1 on localhost:5173, pick NYC_10, inspect "
            "Rank 1 and TreeSHAP, and submit feedback live—before switching to Tokyo TKY_1 to confirm dynamic TKY-3D camera centering."
        ),
        "shows": "Four real annotated 1440x900 WebP screenshots (`predict_nyc`, `map_nyc`, `insights`, `dashboard_benchmarks`) revealed cleanly.",
        "why_matters": "Proves the working interactive website beyond static plots and guides the presenter's exact live demo click path.",
        "qas": [
            ("How is WebGL lag avoided when switching between /predict and /map?", "SpatialMap3D calls `overlayRef.current.finalize()` and `WEBGL_lose_context` inside unmount cleanup with AnimatePresence wait."),
            ("What happens on out-of-coverage Bengaluru demo accounts?", "They display an honest amber COLD START badge returning curated popularity venues rather than guessing New York locations."),
        ],
        "deep_dive": "Full control-by-control audit for all 7 routes & 4 tabs inside Section S15 of `NextLoc_Report.html`.",
        "demo_cue": "LIVE DEMO (60s): Switch to `:5173` -> Login `NYC_10` -> Click Rank #1 pin & SHAP -> Submit feedback -> Switch to `TKY_1` -> Open `/dashboard`.",
    },
    {
        "num": 14,
        "id": "14",
        "kind": "main",
        "timing_sec": 35,
        "timing_5m_sec": 0,
        "skip_5m": True,
        "report_hash": "#/s/14",
        "title": "Privacy controls, rate limits, tests, and TreeSHAP prove localhost trustworthiness",
        "badge": "measured by us",
        "simple_caption": "Local consent toggles, anonymized export, cascade erasure, and automated test suites guard safety.",
        "tech_caption": "46 pytest pass, 5 vitest pass, 92.68 kB entry chunk, 0 Playwright console errors, DPDP consent/purge & WAL.",
        "visual_html": """
        <div class="trust-2x2">
          <div class="t-box step-item" data-step="1"><h4>Explainability + Limits</h4><p>On-demand TreeSHAP waterfall (+209 ms); explicit COLD START badge outside NYC/TKY.</p></div>
          <div class="t-box step-item" data-step="2"><h4>DPDP Local Vault</h4><p>Granular consent (`PUT`), sanitized CSV export, cascade purge (`DELETE /privacy/my-data`).</p></div>
          <div class="t-box step-item" data-step="3"><h4>API & Concurrency</h4><p>HS256 JWT (7d), 600/min &amp; 20/min auth limiters, CORS localhost, SQLite WAL + 30s timeout.</p></div>
          <div class="t-box step-item" data-step="4"><h4>Automated Verification</h4><p><strong>46</strong> pytest pass · <strong>5</strong> vitest pass · <strong>92.68 kB</strong> entry JS · <strong>0</strong> E2E console errors.</p></div>
        </div>""",
        "body_html": "<p>Every claim traces to saved test outputs (`pytest_full.txt`, `vitest.txt`, `verify_model_accuracy.txt`, Playwright audits).</p>",
        "script": (
            "Trustworthiness in NextLoc rests on four concrete pillars running locally with zero external transmission. First, "
            "interpretability and honesty: TreeSHAP decomposes tabular drivers on demand for top predictions while out-of-coverage users "
            "clearly display COLD START status. Second, user agency on /privacy aligns with DPDP data-minimization workflows: users "
            "toggle consent flags, download coordinate-masked CSVs, or execute transactional cascade deletion via DELETE /privacy/my-data "
            "(demonstrated only on disposable test accounts to protect curated data). Third, backend defense combines HS256 JWT tokens, "
            "in-memory HMAC password verification caching (108x faster logins at 3.7 ms), rate limits of 600 requests per minute globally "
            "and 20 per minute on auth, localhost CORS allowlists, and SQLite WAL mode. Fourth, continuous verification: 46 backend "
            "pytests, 5 frontend Vitest checks, lazy code splitting cutting entry JS down from 529 kilobytes to 92.68 kilobytes, full "
            "24,444-row test accuracy checks within 0.55 pp, and Chrome Playwright verification recording zero console or page errors. "
            "Let us conclude with our key engineering lessons learned and next steps."
        ),
        "shows": "2x2 grid covering Explainability, DPDP Vault, Security/WAL, and exact verified suite counts.",
        "why_matters": "Summarizes non-functional engineering rigor—security, privacy, bundle optimization, and automated QA.",
        "qas": [
            ("Why is Vite initial bundle only 92.68 kB when MapLibre and Deck.gl are installed?", "Route-level `React.lazy()` defers 3D WebGL maps and Recharts analytics until navigating onto `/predict`, `/map`, or `/dashboard`."),
            ("What does `api.js` do if an automated script hits HTTP 429?", "Auth enforces 20/min; frontend parses 429 cleanly with retry wait banners without blanking the UI."),
        ],
        "deep_dive": "Full breakdown in `docs/SECURITY_PRIVACY.md` and `docs/PERFORMANCE_DIAGNOSIS.md`.",
        "demo_cue": "",
    },
    {
        "num": 15,
        "id": "15",
        "kind": "main",
        "timing_sec": 45,
        "timing_5m_sec": 30,
        "skip_5m": False,
        "report_hash": "#/s/22",
        "title": "Forensic feature parity mattered more than complexity; H3 two-stage retrieval comes next",
        "badge": "measured by us",
        "simple_caption": "Fixing silent time, leakage, and stack bottlenecks made NextLoc fast and reproducible; open-world retrieval awaits.",
        "tech_caption": "4 Fixes: Split leakage (-6.51 pp), 1,093->16.6 ms weather unblocking, 529->92.7 kB JS + WebGL, 193->2.2 ms poll cache.",
        "visual_html": """
        <div class="conc-grid">
          <div class="fix-list step-item" data-step="1">
            <h4>Top Engineering Fixes Verified</h4>
            <p>• Train-only leakage & local TZ parity fixed (`41 s` full 24k test PASS)</p>
            <p>• Removed blocking weather API (`1,093 ms` max -> `< 20 ms`)</p>
            <p>• WebGL context cleanup & chunk split (`529 -> 92.68 kB` JS)</p>
            <p>• Server telemetry TTL caches (`193.1 -> 2.2 ms` error scan)</p>
          </div>
          <div class="next-list step-item" data-step="2">
            <h4>Future Open-World Roadmap</h4>
            <p>• Two-stage H3 res-8 retrieval + Two-Tower ranker (break 600 POI cap)</p>
            <p>• Adaptive exploration gate for unseen venues (`0.51%` slice)</p>
            <p class="fill-in"><strong>Thank You &amp; Q&amp;A</strong> · [Course / Advisor Fill-in]</p>
          </div>
        </div>""",
        "body_html": "<p>Reproducible baselines, honest limits, and sub-20 ms local inference position NextLoc cleanly for open-world expansion.</p>",
        "script": (
            "Looking back across all phases of NextLoc, our core engineering lesson is straightforward: aligning training and serving "
            "semantics—local timezones, alphabetical 73-slot categories, minute scaling, train-only assertions, and Markov blend sign—proved "
            "worth far more real-world accuracy than chasing deeper architectures blindly. Combined with fixing blocking weather calls "
            "that cut tail latency from 1,093 milliseconds down below 20 milliseconds, caching telemetry endpoints by 84 times to 2.2 "
            "milliseconds, and eliminating WebGL context leaks alongside an 82% entry bundle reduction, every piece runs reliably offline "
            "on localhost. Equally honestly, our error analysis highlights NextLoc's frontier: scaling past 600 discrete venues requires a "
            "two-stage H3 spatial retriever paired with dynamic exploration weighting to solve that 0.51% brand-new venue ceiling, plus "
            "validation temperature scaling to sharpen calibration. Thank you all for listening—all code, live demos, and interactive "
            "appendices run cleanly offline on localhost right now, and I warmly welcome your engineering and academic faculty questions today."
        ),
        "shows": "Before/after resolved engineering wins paired cleanly with grounded future technical roadmap and Q&A prompt.",
        "why_matters": "Leaves faculty examiners with maturity, concrete measured deltas, and an actionable path past current boundaries.",
        "qas": [
            ("If you had two more weeks, what single experiment would you run first?", "Train a lightweight two-stage H3 candidate retriever and dynamic novelty weight gate targeting the 16.05% unseen-venue test slice."),
            ("Can anyone re-verify every claim on another machine cleanly?", "Yes: `bash scripts/check_all.sh` runs pytest, vitest, 24,444-row verify_model_accuracy, and report gates automatically."),
        ],
        "deep_dive": "Master evidence ledger & appendices open on Report `http://localhost:5180/#/s/25`.",
        "demo_cue": "Keep terminal & Landing hub (`:5190`) ready during open floor Q&A.",
    },
]

BACKUP_SLIDES = [
    {
        "num": 16,
        "id": "b1",
        "kind": "backup",
        "report_hash": "#/s/06",
        "title": "Backup B1 — Ensemble Blending Equations & NYC_1000 Step Numbers",
        "visual_html": """
        <div class="backup-card">
          <div class="formula-box">$$\\mathbf{p}_{\\text{ens}} = 0.20\\,\\mathbf{p}_{\\text{xgb}} + 0.20\\,\\mathbf{p}_{\\text{gru}} + 0.60\\,(0.40\\,\\mathbf{P}_{\\text{trans}}[p_t,:] + 0.60\\,\\mathbf{P}_{\\text{user}}[u,:])$$</div>
          <p><strong>NYC_1000 Worked Top-3:</strong> Train Station #23 (<strong>46.14%</strong>, True #1) · Train Station #76 (39.45%) · Stadium #4 (2.01%)</p>
        </div>""",
        "body_html": "<p>Backup — Not part of the 15 main slides. Exact late-fusion math verified at ensemble_adapter.py:278 and NYC_1000 step trace.</p>",
    },
    {
        "num": 17,
        "id": "b2",
        "kind": "backup",
        "report_hash": "#/s/08",
        "title": "Backup B2 — Full 7-Model Benchmark (Measured vs Delivered Notebook)",
        "visual_html": """
        <table class="res-table">
          <thead><tr><th>Model (N=24,444)</th><th>Meas. Acc@1 / NB</th><th>Meas. Acc@5 / NB</th><th>Meas. Acc@10 / NB</th><th>Meas. MRR / NB</th></tr></thead>
          <tbody>
            <tr><td>MostFrequent</td><td>0.3216 / 0.3204</td><td>0.6512 / 0.6535</td><td>0.7469 / 0.7509</td><td>0.4665 / 0.4675</td></tr>
            <tr><td>Markov-1</td><td>0.2653 / 0.2651</td><td>0.5120 / 0.5111</td><td>0.6134 / 0.6126</td><td>0.3821 / 0.3816</td></tr>
            <tr><td>Markov+User</td><td>0.3316 / 0.3315</td><td>0.6815 / 0.6812</td><td>0.7783 / 0.7780</td><td>0.4869 / 0.4868</td></tr>
            <tr><td>XGBoost</td><td>0.3500 / 0.3554</td><td>0.6359 / 0.6401</td><td>0.7277 / 0.7286</td><td>0.4820 / 0.4861</td></tr>
            <tr><td>GRU</td><td>0.3436 / 0.3438</td><td>0.6428 / 0.6426</td><td>0.7346 / 0.7349</td><td>0.4809 / 0.4810</td></tr>
            <tr><td>Ens(XGB+GRU)</td><td>0.3665 / 0.3706</td><td>0.6681 / 0.6690</td><td>0.7579 / 0.7572</td><td>0.5032 / 0.5058</td></tr>
            <tr class="hi"><td><strong>Ens(+Markov+User)</strong></td><td>0.3656 / 0.3681</td><td><strong>0.6928 / 0.6935</strong></td><td><strong>0.7901 / 0.7905</strong></td><td><strong>0.5118 / 0.5135</strong></td></tr>
          </tbody>
        </table>""",
        "body_html": "<p>Backup — Not part of the 15 main slides. Every cell passes within 0.54 pp of `results_table.csv`.</p>",
    },
    {
        "num": 18,
        "id": "b3",
        "kind": "backup",
        "report_hash": "#/s/09",
        "title": "Backup B3 — Stratified Error Cuts Across Categories & Hours",
        "visual_html": """
        <div class="cuts-3">
          <div class="cut-card"><h5>Best Categories</h5><p>Home: <strong>77.46%</strong> Acc@1<br>Gym: <strong>70.10%</strong> Acc@1<br>Office: <strong>64.78%</strong> Acc@1</p></div>
          <div class="cut-card"><h5>Hardest Categories</h5><p>Electronics: <strong>6.82%</strong> Acc@1<br>Bookstore: <strong>16.12%</strong> Acc@1<br>Mall: <strong>18.43%</strong> Acc@1</p></div>
          <div class="cut-card"><h5>Clock Extremes</h5><p>Morning (05-11): <strong>41.00%</strong><br>Afternoon (12-16): <strong>28.64%</strong><br>Evening (17-20): <strong>37.16%</strong></p></div>
        </div>""",
        "body_html": "<p>Backup — Not part of the 15 main slides. Transit stations account for 67.64% (16,534 rows) at 36.89% Acc@1.</p>",
    },
    {
        "num": 19,
        "id": "b4",
        "kind": "backup",
        "report_hash": "#/s/10",
        "title": "Backup B4 — Ten-Bin Reliability & Expected Calibration Error (ECE = 0.0562)",
        "visual_html": """
        <table class="res-table compact">
          <thead><tr><th>Bin</th><th>Count</th><th>Mean Conf</th><th>Empirical Acc</th><th>Gap</th></tr></thead>
          <tbody>
            <tr><td>0–10%</td><td>941</td><td>8.56%</td><td>7.97%</td><td>-0.59 pp</td></tr>
            <tr><td>20–30%</td><td>6,382</td><td>24.73%</td><td>29.13%</td><td>+4.40 pp</td></tr>
            <tr><td>40–50%</td><td>2,528</td><td>44.51%</td><td>56.57%</td><td>+12.05 pp</td></tr>
            <tr><td>60–70%</td><td>834</td><td>64.71%</td><td>74.94%</td><td>+10.23 pp</td></tr>
            <tr><td>80–90%</td><td>366</td><td>84.42%</td><td>85.25%</td><td>+0.83 pp</td></tr>
            <tr><td>90–100%</td><td>357</td><td>95.58%</td><td>95.24%</td><td>-0.34 pp</td></tr>
          </tbody>
        </table>""",
        "body_html": "<p>Backup — Not part of the 15 main slides. Mid-bin under-confidence comes from convex averaging across three model simplexes.</p>",
    },
    {
        "num": 20,
        "id": "b5",
        "kind": "backup",
        "report_hash": "#/s/11",
        "title": "Backup B5 — FastAPI Endpoints & 10-Table SQLite WAL Schema",
        "visual_html": """
        <div class="cuts-3">
          <div class="cut-card"><h5>Auth &amp; Map Routes</h5><p>`/auth/login` (20/min)<br>`/checkin`, `/history/{id}`<br>`/places/search`, `/nearby`</p></div>
          <div class="cut-card"><h5>AI &amp; Ops Routes</h5><p>`/predict`, `/predict/batch`<br>`/metrics`, `/system/drift`<br>`/admin/model-version`</p></div>
          <div class="cut-card"><h5>SQLite WAL Tables</h5><p>2,687 users · 640 places<br>233,060 check-ins<br>12,665 feature_store rows</p></div>
        </div>""",
        "body_html": "<p>Backup — Not part of the 15 main slides. OpenAPI schema verified in docs/openapi.json; WAL + 30s timeout enabled.</p>",
    },
    {
        "num": 21,
        "id": "b6",
        "kind": "backup",
        "report_hash": "#/s/20",
        "title": "Backup B6 — Explicit Limitations & Concrete Mitigations",
        "visual_html": """
        <div class="cuts-3">
          <div class="cut-card"><h5>Closed 600 POIs</h5><p>Only 300 NYC + 300 TKY venues predictable; outside cities fall back cleanly via `COLD START`.</p></div>
          <div class="cut-card"><h5>Unseen Destinations</h5><p>Brand-new places (`16.05%`) drop to `0.51% Acc@1`; future dynamic exploration gate addresses this.</p></div>
          <div class="cut-card"><h5>Demo Data Mutations</h5><p>UI `/checkin`, feedback, and `/privacy/my-data` mutate local DB; `scripts/db_backup.py` restores clean state.</p></div>
        </div>""",
        "body_html": "<p>Backup — Not part of the 15 main slides. Stated transparently per Truth Rule T5.</p>",
    },
]

# Verify word counts cleanly before generating HTML
print("Checking slide metrics:")
for s in MAIN_SLIDES:
    sw = wc(s["script"])
    bw = wc(s["body_html"])
    if not (150 <= sw <= 250):
        raise ValueError(f"Slide {s['num']} script word count {sw} out of [150,250]!")
    if bw > 35:
        raise ValueError(f"Slide {s['num']} body word count {bw} exceeds 35!")
    print(f"  Slide {s['num']:2d}: script={sw}w, body={bw}w, Q&As={len(s['qas'])}")

# Save structured JSON for Vue report #/presentation
with open(os.path.join(SLIDES_DIR, "slides_data.json"), "w") as f:
    json.dump({"main": MAIN_SLIDES, "backups": BACKUP_SLIDES}, f, indent=2)

# Build slides/index.html
SLIDES_JSON = json.dumps(MAIN_SLIDES + BACKUP_SLIDES)

HTML_HEAD = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>NextLoc — Presentation Deck (15 Slides + 6 Backups)</title>
<style>
  :root {
    --bg: #f8fafc; --surface: #ffffff; --text: #1e293b; --muted: #475569;
    --navy: #35495e; --green: #42b883; --green-dark: #15803d; --border: #cbd5e1;
    --accent-soft: #ecfdf5; --warn-soft: #fef2f2; --warn-text: #991b1b;
  }
  [data-theme="dark"] {
    --bg: #0f172a; --surface: #1e293b; --text: #f1f5f9; --muted: #cbd5e1;
    --navy: #e2e8f0; --green: #42b883; --green-dark: #4ade80; --border: #334155;
    --accent-soft: #064e3b; --warn-soft: #450a0a; --warn-text: #fca5a5;
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 100%; height: 100%; overflow: hidden; font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: var(--bg); color: var(--text); }
  #viewport { width: 100vw; height: 100vh; display: flex; align-items: center; justify-content: center; position: relative; }
  #stage {
    width: 1920px; height: 1080px; background: var(--surface); border-radius: 18px;
    border: 2px solid var(--border); box-shadow: 0 24px 70px rgba(0,0,0,0.18);
    transform-origin: center center; display: flex; flex-direction: column;
    padding: 58px 84px 48px; position: relative; overflow: hidden;
  }
  .slide-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px; }
  .brand-tag { font-size: 20px; font-weight: 700; color: var(--green-dark); letter-spacing: 0.04em; text-transform: uppercase; }
  .badge { display: inline-flex; align-items: center; gap: 8px; padding: 8px 18px; border-radius: 999px; font-size: 20px; font-weight: 700; background: var(--accent-soft); color: var(--green-dark); border: 1.5px solid var(--green); }
  .backup-banner { background: #fef3c7; color: #92400e; border: 2px solid #f59e0b; padding: 8px 20px; border-radius: 10px; font-size: 22px; font-weight: 800; margin-bottom: 14px; display: inline-block; }
  h1.action-title { font-size: 46px; line-height: 1.18; font-weight: 800; color: var(--navy); margin-bottom: 20px; }
  .caption-bar { font-size: 26px; color: var(--muted); background: var(--bg); border-left: 6px solid var(--green); padding: 14px 24px; border-radius: 0 12px 12px 0; margin-bottom: 26px; font-weight: 500; }
  .stage-main { flex: 1; display: flex; flex-direction: column; justify-content: center; gap: 24px; min-height: 0; }
  .body-text { font-size: 28px; line-height: 1.45; color: var(--text); font-weight: 500; }
  .slide-footer { display: flex; justify-content: space-between; align-items: center; padding-top: 20px; border-top: 1.5px solid var(--border); font-size: 22px; color: var(--muted); }
  .slide-footer a { color: var(--green-dark); font-weight: 700; text-decoration: none; }
  /* Visual widgets inside 1920x1080 */
  .slide-svg { width: 100%; max-height: 360px; }
  .hero-meta, .split-vis, .compare-boxes, .cuts-3, .conc-grid { display: flex; gap: 28px; align-items: stretch; }
  .hero-meta { flex-wrap: wrap; justify-content: space-between; align-items: center; margin-top: 8px; }
  .stat-pill { background: var(--accent-soft); border: 2px solid var(--green); color: var(--navy); padding: 14px 26px; border-radius: 14px; font-size: 30px; font-weight: 800; }
  .stat-pill small { font-size: 20px; color: var(--muted); font-weight: 600; }
  .fill-in { font-size: 24px; color: var(--muted); }
  .dot-matrix { flex: 1.1; background: var(--bg); padding: 28px; border-radius: 16px; border: 1.5px solid var(--border); display: flex; flex-direction: column; gap: 18px; justify-content: center; align-items: center; }
  .grid-600-visual { width: 100%; height: 240px; border-radius: 10px; background-image: radial-gradient(var(--green) 3.5px, transparent 4px); background-size: 26px 24px; opacity: 0.85; border: 2px solid var(--border); }
  .chip-stack { flex: 0.9; display: flex; flex-direction: column; gap: 18px; justify-content: center; }
  .uc-chip { padding: 22px 28px; border-radius: 14px; background: var(--bg); border: 2px solid var(--green); font-size: 28px; font-weight: 700; color: var(--navy); }
  .bad-box, .good-box, .cut-card, .f-card, .t-box, .fix-list, .next-list { flex: 1; padding: 26px 30px; border-radius: 16px; border: 2px solid var(--border); background: var(--bg); font-size: 26px; line-height: 1.42; }
  .bad-box { border-color: #ef4444; background: var(--warn-soft); color: var(--warn-text); }
  .good-box { border-color: var(--green); background: var(--accent-soft); }
  .bad-box h4, .good-box h4, .cut-card h5, .f-card h5, .t-box h4, .fix-list h4, .next-list h4 { font-size: 28px; margin-bottom: 12px; color: var(--navy); }
  .funnel-bars, .ladder-5 { display: flex; flex-direction: column; gap: 14px; }
  .bar-row { display: flex; align-items: center; gap: 20px; font-size: 26px; font-weight: 600; }
  .bar-row > span { width: 410px; flex-shrink: 0; }
  .bar-track { flex: 1; background: var(--bg); border-radius: 12px; overflow: hidden; border: 1.5px solid var(--border); }
  .bar-fill { background: var(--green); color: #0f172a; padding: 12px 20px; font-weight: 800; font-size: 25px; white-space: nowrap; }
  .w100 { width: 100%; } .w30 { width: 58%; } .w24 { width: 49%; } .w15 { width: 32%; background: #38bdf8; }
  .tl-track { display: flex; gap: 8px; border-radius: 16px; overflow: hidden; font-size: 26px; font-weight: 800; text-align: center; }
  .tl-seg { padding: 34px 14px; color: #fff; }
  .tl-seg.seed { width: 14%; background: #64748b; } .tl-seg.train { width: 52%; background: #35495e; }
  .tl-seg.val { width: 17%; background: #0ea5e9; } .tl-seg.test { width: 17%; background: #42b883; color: #0f172a; }
  .leak-warn { background: var(--warn-soft); color: var(--warn-text); border: 2px solid #ef4444; padding: 20px 28px; border-radius: 14px; font-size: 26px; }
  .eda-grid { display: flex; gap: 28px; }
  .stacked-wrap, .city-hours { flex: 1; background: var(--bg); padding: 28px; border-radius: 16px; border: 1.5px solid var(--border); font-size: 27px; display: flex; flex-direction: column; gap: 18px; }
  .stacked-bar { display: flex; height: 74px; border-radius: 12px; overflow: hidden; font-size: 22px; font-weight: 800; color: #fff; text-align: center; line-height: 74px; }
  .sb1 { background: #35495e; } .sb2 { background: #42b883; color: #0f172a; } .sb3 { background: #f59e0b; color: #0f172a; }
  .four-cards { display: grid; grid-template-columns: repeat(4, 1fr); gap: 18px; }
  .gain-bars { display: flex; flex-direction: column; gap: 12px; font-size: 26px; margin-top: 14px; }
  .gain-bars > div { display: flex; align-items: center; gap: 16px; }
  .gain-bars span { width: 260px; font-weight: 700; }
  .g-bar { background: var(--green); color: #0f172a; padding: 8px 18px; border-radius: 10px; font-weight: 800; }
  .lad-step { background: var(--bg); border: 1.5px solid var(--border); border-left: 8px solid var(--green); padding: 14px 24px; border-radius: 12px; font-size: 26px; display: flex; justify-content: space-between; }
  .blend-flow { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; }
  .branch { background: var(--bg); border: 2px solid var(--green); padding: 26px; border-radius: 16px; text-align: center; font-size: 28px; display: flex; flex-direction: column; gap: 10px; }
  .sum-box { grid-column: 1 / -1; background: var(--accent-soft); border: 2px solid var(--green); padding: 22px; border-radius: 16px; text-align: center; font-size: 28px; }
  .res-table { width: 100%; border-collapse: collapse; font-size: 26px; }
  .res-table th, .res-table td { padding: 12px 18px; border-bottom: 1.5px solid var(--border); text-align: left; }
  .res-table th { background: var(--navy); color: #fff; }
  .res-table tr.hi { background: var(--accent-soft); }
  .res-table td.best { color: var(--green-dark); font-weight: 900; }
  .hop-chain { display: flex; align-items: center; gap: 12px; }
  .hop { flex: 1; background: var(--bg); border: 2px solid var(--green); padding: 26px 14px; border-radius: 16px; text-align: center; font-size: 27px; font-weight: 800; }
  .hop small { display: block; margin-top: 8px; font-size: 22px; color: var(--muted); font-weight: 600; }
  .arr { font-size: 36px; font-weight: 900; color: var(--green-dark); }
  .mini-note { font-size: 26px; color: var(--muted); text-align: center; }
  .shot-quad { display: grid; grid-template-columns: repeat(4, 1fr); gap: 18px; align-items: start; }
  .shot-quad figure { background: var(--bg); border: 1.5px solid var(--border); border-radius: 12px; padding: 10px; text-align: center; }
  .shot-quad img { width: 100%; height: 275px; object-fit: cover; border-radius: 8px; }
  .shot-quad figcaption { font-size: 22px; font-weight: 700; margin-top: 8px; color: var(--navy); }
  .trust-2x2 { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
  .formula-box { font-size: 28px; background: var(--bg); padding: 24px; border-radius: 14px; border: 2px solid var(--green); margin-bottom: 18px; font-family: ui-monospace, monospace; }
  .hidden-step { opacity: 0.14; transition: opacity 0.25s; }
  .revealed-step { opacity: 1; transition: opacity 0.25s; }
  /* Controls HUD */
  #hud-bar { position: fixed; bottom: 14px; left: 50%; transform: translateX(-50%); background: rgba(15,23,42,0.88); color: #f8fafc; padding: 8px 18px; border-radius: 999px; display: flex; gap: 14px; align-items: center; font-size: 13px; z-index: 50; backdrop-filter: blur(8px); }
  #hud-bar button { background: rgba(255,255,255,0.12); color: #fff; border: 1px solid rgba(255,255,255,0.22); border-radius: 6px; padding: 4px 10px; cursor: pointer; font-weight: 600; font-size: 12px; }
  #hud-bar button.active { background: #42b883; color: #0f172a; border-color: #42b883; }
  #progress-line { position: fixed; top: 0; left: 0; height: 4px; background: #42b883; transition: width 0.25s; z-index: 60; }
  .drawer { position: fixed; top: 0; right: 0; bottom: 0; width: 440px; max-width: 92vw; background: var(--surface); border-left: 2px solid var(--border); padding: 24px; overflow-y: auto; z-index: 80; box-shadow: -10px 0 35px rgba(0,0,0,0.25); display: none; }
  .drawer.open { display: block; }
  .drawer h3 { font-size: 18px; color: var(--navy); margin-bottom: 12px; }
  .drawer p, .drawer li { font-size: 14px; line-height: 1.55; margin-bottom: 10px; color: var(--text); }
  #overview-modal { position: fixed; inset: 0; background: rgba(15,23,42,0.92); z-index: 90; padding: 36px; overflow-y: auto; display: none; }
  #overview-modal.open { display: block; }
  .ov-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 16px; max-width: 1400px; margin: 0 auto; }
  .ov-card { background: var(--surface); color: var(--text); padding: 16px; border-radius: 12px; border: 2px solid var(--border); cursor: pointer; }
  .ov-card.curr { border-color: #42b883; }
  @media (prefers-reduced-motion: reduce) { * { transition: none !important; animation: none !important; } }
  @media print {{
    @page {{ size: 1920px 1080px; margin: 0; }}
    html, body {{ overflow: visible; height: auto; background: #fff; margin: 0; padding: 0; }}
    #hud-bar, #progress-line, .drawer, #overview-modal {{ display: none !important; }}
    #viewport {{ display: block; width: auto; height: auto; }}
    #stage.print-batch {{ display: block !important; width: auto !important; height: auto !important; transform: none !important; box-shadow: none !important; border: none !important; padding: 0 !important; }}
    .print-slide-stage {{ width: 1920px; height: 1080px; background: var(--surface); display: flex; flex-direction: column; padding: 58px 84px 48px; page-break-after: always; overflow: hidden; }}
    .print-slide-stage:last-child {{ page-break-after: auto; }}
  }}
</style>
</head>
<body>
<div id="progress-line"></div>
<div id="viewport">
  <div id="stage"></div>
</div>

<div id="hud-bar">
  <button id="btn-prev" title="Previous (Left)">&larr;</button>
  <span id="counter">1 / 15</span>
  <button id="btn-next" title="Next (Right)">&rarr;</button>
  <button id="btn-step" title="Step-Reveal (S)">S Steps</button>
  <button id="btn-lang" title="Simple / Technical (L)">L Tech</button>
  <button id="btn-notes" title="Speaker Notes (N)">N Notes</button>
  <button id="btn-deep" title="Deep Dive (D)">D Deep</button>
  <button id="btn-overview" title="Overview Grid (O)">O Grid</button>
  <button id="btn-theme" title="Theme (T)">T Theme</button>
  <button id="btn-full" title="Fullscreen (F)">F Full</button>
  <span id="timer-badge">00:00</span>
</div>

<aside id="notes-drawer" class="drawer">
  <h3>Speaker Notes &amp; Q&amp;A <button onclick="togglePanel('notes')" style="float:right">×</button></h3>
  <div id="notes-content"></div>
</aside>

<aside id="deep-drawer" class="drawer">
  <h3>Technical Deep Dive <button onclick="togglePanel('deep')" style="float:right">×</button></h3>
  <div id="deep-content"></div>
</aside>

<div id="overview-modal">
  <div style="max-width:1400px;margin:0 auto 16px;display:flex;justify-content:space-between;color:#fff">
    <h2>Slide Overview (15 Main + 6 Backups)</h2>
    <button onclick="toggleOverview(false)" style="padding:6px 14px;font-weight:700">Close (Esc)</button>
  </div>
  <div id="ov-grid" class="ov-grid"></div>
</div>
"""

HTML_SCRIPT = f"""<script>
const SLIDES = {SLIDES_JSON};
let idx = 0, stepMode = true, revealCount = 99, techMode = true, theme = 'light', openPanel = null;
const t0 = Date.now();
setInterval(() => {{
  const s = Math.floor((Date.now() - t0) / 1000);
  const m = String(Math.floor(s / 60)).padStart(2, '0');
  document.getElementById('timer-badge').textContent = m + ':' + String(s % 60).padStart(2, '0');
}}, 1000);

function scaleStage() {{
  const st = document.getElementById('stage');
  const scale = Math.min((window.innerWidth - 28) / 1920, (window.innerHeight - 64) / 1080);
  st.style.transform = 'scale(' + Math.max(scale, 0.15) + ')';
}}
window.addEventListener('resize', scaleStage);

function readHash() {{
  const h = (location.hash || '#1').replace('#', '').toLowerCase();
  const found = SLIDES.findIndex(x => x.id === h || String(x.num) === h);
  if (found >= 0) idx = found;
}}

function slideMarkup(s) {{
  const cap = s.kind === 'backup' ? '' : `<div class="caption-bar">${{techMode ? s.tech_caption : s.simple_caption}}</div>`;
  const bnr = s.kind === 'backup' ? `<div class="backup-banner">Backup — Not part of the 15 main slides</div>` : '';
  const bdg = s.badge ? `<span class="badge">✓ ${{s.badge}}</span>` : '';
  return `
    <div class="slide-header">
      <span class="brand-tag">NextLoc · Spatial Intelligence</span>
      ${{bdg}}
    </div>
    ${{bnr}}
    <h1 class="action-title">${{s.title}}</h1>
    ${{cap}}
    <div class="stage-main">
      ${{s.visual_html}}
      <div class="body-text">${{s.body_html}}</div>
    </div>
    <div class="slide-footer">
      <span>Slide ${{s.kind === 'backup' ? s.id.toUpperCase() : s.num}}</span>
      <a href="http://localhost:5180/${{s.report_hash || '#/s/00'}}" target="_blank" rel="noopener">Full detail in Report &rarr;</a>
    </div>`;
}}

function animateCounts(root) {{
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  root.querySelectorAll('.count-up').forEach(el => {{
    const target = parseFloat(el.dataset.target || '0');
    const suffix = el.dataset.suffix || '';
    let step = 0; const total = 12;
    const id = setInterval(() => {{
      step++;
      const val = (target * step / total).toFixed(target % 1 === 0 ? 0 : 2);
      el.textContent = val + suffix;
      if (step >= total) {{ clearInterval(id); el.textContent = target.toFixed(2) + suffix; }}
    }}, 22);
  }});
}}

function render() {{
  const params = new URLSearchParams(location.search);
  const printMode = params.get('print');
  const stage = document.getElementById('stage');
  if (printMode === 'main' || printMode === 'backups') {{
    const subset = SLIDES.filter(s => printMode === 'main' ? s.kind === 'main' : s.kind === 'backup');
    stage.classList.add('print-batch');
    stage.innerHTML = subset.map(s => `<div class="print-slide-stage">${{slideMarkup(s)}}</div>`).join('');
    document.getElementById('hud-bar').style.display = 'none';
    document.getElementById('progress-line').style.display = 'none';
    return;
  }}

  const s = SLIDES[idx];
  location.hash = '#' + s.id;
  document.getElementById('progress-line').style.width = ((idx + 1) / SLIDES.length * 100) + '%';
  document.getElementById('counter').textContent = s.kind === 'backup' ? s.id.toUpperCase() + ' (Backup)' : (s.num + ' / 15');
  stage.classList.remove('print-batch');
  stage.innerHTML = slideMarkup(s);
  animateCounts(stage);

  // Apply step reveal
  const steps = Array.from(stage.querySelectorAll('.step-item'));
  if (!stepMode) revealCount = 99;
  steps.forEach((el, i) => {{
    el.classList.toggle('hidden-step', stepMode && i >= revealCount);
    el.classList.toggle('revealed-step', !stepMode || i < revealCount);
  }});

  // Update notes & deep dive
  if (s.kind === 'main') {{
    const qas = s.qas.map(([q,a]) => `<li><strong>Q: ${{q}}</strong><br>${{a}}</li>`).join('');
    document.getElementById('notes-content').innerHTML = `
      <p><strong>Target Timing:</strong> ${{s.timing_sec}}s (5-min skip: ${{s.skip_5m ? 'SKIP' : s.timing_5m_sec + 's'}})</p>
      ${{s.demo_cue ? `<p style="background:#ecfdf5;padding:10px;border-radius:8px;border:1px solid #42b883"><strong>Demo Cue:</strong> ${{s.demo_cue}}</p>` : ''}}
      <p><strong>Read-Aloud Script:</strong></p><p>${{s.script}}</p>
      <p><strong>What this slide shows:</strong> ${{s.shows}}</p>
      <p><strong>Why it matters:</strong> ${{s.why_matters}}</p>
      <p><strong>Likely Questions:</strong></p><ul>${{qas}}</ul>`;
    document.getElementById('deep-content').innerHTML = `<p>${{s.deep_dive}}</p><p><a href="guide.html" target="_blank">Open Complete Presenter Guide &rarr;</a></p>`;
  }} else {{
    document.getElementById('notes-content').innerHTML = `<p>Backup slide ${{s.id.toUpperCase()}} supporting Q&amp;A deep dives.</p>`;
    document.getElementById('deep-content').innerHTML = `<p>Linked report section: <a href="http://localhost:5180/${{s.report_hash}}" target="_blank">${{s.report_hash}}</a></p>`;
  }}

  document.getElementById('btn-step').classList.toggle('active', stepMode);
  document.getElementById('btn-lang').textContent = techMode ? 'L Tech' : 'L Simple';
  scaleStage();
}}

function goNext() {{
  const steps = document.querySelectorAll('#stage .step-item').length;
  if (stepMode && revealCount < steps) {{ revealCount++; render(); return; }}
  if (idx < SLIDES.length - 1) {{ idx++; revealCount = stepMode ? 1 : 99; render(); }}
}}
function goPrev() {{
  if (idx > 0) {{ idx--; revealCount = 99; render(); }}
}}
function togglePanel(name) {{
  openPanel = openPanel === name ? null : name;
  document.getElementById('notes-drawer').classList.toggle('open', openPanel === 'notes');
  document.getElementById('deep-drawer').classList.toggle('open', openPanel === 'deep');
}}
function toggleOverview(force) {{
  const m = document.getElementById('overview-modal');
  const open = typeof force === 'boolean' ? force : !m.classList.contains('open');
  m.classList.toggle('open', open);
  if (open) {{
    document.getElementById('ov-grid').innerHTML = SLIDES.map((s, i) => `
      <div class="ov-card ${{i===idx?'curr':''}}" onclick="idx=${{i}};revealCount=99;toggleOverview(false);render();">
        <strong>${{s.kind==='backup' ? s.id.toUpperCase() : '#'+s.num}}</strong>
        <p style="margin-top:6px;font-size:14px">${{s.title}}</p>
      </div>`).join('');
  }}
}}

document.getElementById('btn-next').onclick = goNext;
document.getElementById('btn-prev').onclick = goPrev;
document.getElementById('btn-step').onclick = () => {{ stepMode = !stepMode; revealCount = stepMode ? 1 : 99; render(); }};
document.getElementById('btn-lang').onclick = () => {{ techMode = !techMode; render(); }};
document.getElementById('btn-notes').onclick = () => togglePanel('notes');
document.getElementById('btn-deep').onclick = () => togglePanel('deep');
document.getElementById('btn-overview').onclick = () => toggleOverview();
document.getElementById('btn-theme').onclick = () => {{ theme = theme==='light'?'dark':'light'; document.documentElement.setAttribute('data-theme', theme); }};
document.getElementById('btn-full').onclick = () => {{ document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); }};

document.addEventListener('keydown', e => {{
  if (e.key === 'ArrowRight' || e.key === ' ') {{ e.preventDefault(); goNext(); }}
  else if (e.key === 'ArrowLeft') {{ e.preventDefault(); goPrev(); }}
  else if (e.key === 'Home') {{ idx = 0; revealCount = 99; render(); }}
  else if (e.key === 'End') {{ idx = 14; revealCount = 99; render(); }}
  else if (e.key === 's' || e.key === 'S') {{ stepMode = !stepMode; revealCount = stepMode ? 1 : 99; render(); }}
  else if (e.key === 'l' || e.key === 'L') {{ techMode = !techMode; render(); }}
  else if (e.key === 'n' || e.key === 'N') {{ togglePanel('notes'); }}
  else if (e.key === 'd' || e.key === 'D') {{ togglePanel('deep'); }}
  else if (e.key === 'o' || e.key === 'O') {{ toggleOverview(); }}
  else if (e.key === 't' || e.key === 'T') {{ theme = theme==='light'?'dark':'light'; document.documentElement.setAttribute('data-theme', theme); }}
  else if (e.key === 'f' || e.key === 'F') {{ document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); }}
  else if (e.key === 'Escape') {{ toggleOverview(false); togglePanel(null); }}
}});

let tx = 0;
document.addEventListener('touchstart', e => tx = e.touches[0].clientX);
document.addEventListener('touchend', e => {{
  const dx = e.changedTouches[0].clientX - tx;
  if (dx < -50) goNext(); else if (dx > 50) goPrev();
}});

readHash(); revealCount = 99; render();
</script>
</body>
</html>"""

with open(os.path.join(SLIDES_DIR, "index.html"), "w") as f:
    f.write(HTML_HEAD + "\n" + HTML_SCRIPT)

# Build slides/guide.html
CHEAT_SHEET = [
    ("Raw Foursquare Corpus", "801,131 check-ins (227,428 NYC + 573,703 Tokyo)", "measured by us"),
    ("Curated Corpus & Splits", "231,796 check-ins · 2,682 users · 600 POIs · 181,666/23,004/24,444", "measured by us"),
    ("Feature Store & Leakage", "12,665 train-only rows · Leakage penalty = -6.51 pp XGB Acc@1", "measured by us"),
    ("Revisit & Oracle Ceiling", "82.81% in-train revisits · 24.33% immediate repeats · 16.05% brand-new", "measured by us"),
    ("Solo Baselines (Test)", "MostFrequent 65.12% · Markov+User 68.15% · XGBoost 63.59% Acc@5", "measured by us"),
    ("Final 3-Way Ensemble", "36.56% Acc@1 · 69.28% Acc@5 · 79.01% Acc@10 · 0.5118 MRR", "measured by us"),
    ("Notebook Reference", "36.81% Acc@1 · 69.35% Acc@5 · 79.05% Acc@10 · 0.5135 MRR", "reported by the training notebook"),
    ("City & Novelty Cuts", "NYC 47.67% vs TKY 34.47% Acc@1 · Brand-new 0.51% Acc@1", "measured by us"),
    ("Calibration (ECE)", "ECE = 0.0562 (mean top-1 confidence 31.00% vs accuracy 36.56%)", "measured by us"),
    ("Warm Latency (100 runs)", "16.60 ms p50 (17.17 p95) no-SHAP · +209.37 ms TreeSHAP on demand", "measured by us"),
    ("Artifact Scale", "XGBoost 34,800 trees (75.6 MB) · LocationGRU 200,040 weights", "measured by us"),
    ("Verification Suites", "46 pytest pass · 5 vitest pass · 92.68 kB entry JS · 0 E2E errors", "measured by us"),
]

cheat_rows = "\n".join(
    f"<tr><td><strong>{k}</strong></td><td>{v}</td><td><span class='g-badge'>{b}</span></td></tr>"
    for k, v, b in CHEAT_SHEET
)
timing_rows = "\n".join(
    f"<tr><td>#{s['num']}</td><td>{s['title']}</td><td>{s['timing_sec']}s</td><td>{'SKIP' if s['skip_5m'] else str(s['timing_5m_sec'])+'s'}</td></tr>"
    for s in MAIN_SLIDES
)
total_10m = sum(s["timing_sec"] for s in MAIN_SLIDES)
total_5m = sum(s["timing_5m_sec"] for s in MAIN_SLIDES if not s["skip_5m"])

slide_blocks = []
for s in MAIN_SLIDES:
    qas = "".join(f"<li><strong>{q}</strong><br>{a}</li>" for q, a in s["qas"])
    cue = f"<div class='cue'><strong>Demo Cue:</strong> {s['demo_cue']}</div>" if s["demo_cue"] else ""
    slide_blocks.append(f"""
    <section class="g-slide" id="guide-{s['num']}">
      <div class="g-head"><span class="g-num">Slide {s['num']} · {s['timing_sec']}s</span> <a href="index.html#{s['num']}">Open Slide &rarr;</a></div>
      <h2>{s['title']}</h2>
      <div class="g-meta"><strong>Simple:</strong> {s['simple_caption']}<br><strong>Technical:</strong> {s['tech_caption']}</div>
      {cue}
      <p><strong>Full Script ({wc(s['script'])} words):</strong> {s['script']}</p>
      <p><strong>What this shows:</strong> {s['shows']} | <strong>Why it matters:</strong> {s['why_matters']}</p>
      <ul>{qas}</ul>
    </section>""")

guide_html = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>NextLoc — Presenter Guide &amp; Cheat Sheet</title>
<style>
  body {{ font-family: system-ui, -apple-system, sans-serif; line-height: 1.6; max-width: 960px; margin: 0 auto; padding: 32px 24px; color: #1e293b; background: #f8fafc; }}
  h1, h2 {{ color: #35495e; }}
  .nav {{ display: flex; gap: 12px; margin-bottom: 24px; flex-wrap: wrap; }}
  .nav a {{ background: #42b883; color: #0f172a; font-weight: 700; text-decoration: none; padding: 8px 16px; border-radius: 8px; }}
  table {{ width: 100%; border-collapse: collapse; margin: 18px 0 32px; background: #fff; border: 1px solid #cbd5e1; }}
  th, td {{ padding: 10px 14px; border-bottom: 1px solid #e2e8f0; text-align: left; font-size: 14px; }}
  th {{ background: #35495e; color: #fff; }}
  .g-badge {{ display: inline-block; padding: 2px 8px; border-radius: 999px; background: #ecfdf5; color: #15803d; font-size: 12px; font-weight: 700; }}
  .g-slide {{ background: #fff; border: 1px solid #cbd5e1; border-radius: 12px; padding: 22px; margin-bottom: 22px; page-break-inside: avoid; }}
  .g-head {{ display: flex; justify-content: space-between; font-weight: 700; color: #15803d; margin-bottom: 6px; }}
  .g-meta {{ background: #f1f5f9; padding: 10px 14px; border-radius: 8px; font-size: 14px; margin-bottom: 12px; }}
  .cue {{ background: #ecfdf5; border-left: 4px solid #42b883; padding: 8px 12px; margin-bottom: 10px; font-size: 14px; }}
  @media print {{ .nav {{ display: none; }} body {{ background: #fff; }} }}
</style>
</head>
<body>
<div class="nav">
  <a href="index.html">Open Slide Deck (:5181)</a>
  <a href="http://localhost:5180/">Open Technical Report (:5180)</a>
  <a href="http://localhost:5173/">Open Live App (:5173)</a>
</div>
<h1>NextLoc Presenter Guide, Scripts &amp; Timing Plans</h1>

<h2>One-Page Number Cheat Sheet (12 Key Claims)</h2>
<table>
  <thead><tr><th>Claim</th><th>Verified Value</th><th>Provenance Badge</th></tr></thead>
  <tbody>{cheat_rows}</tbody>
</table>

<h2>10-Minute ({total_10m}s) &amp; 5-Minute ({total_5m}s) Timing Plans</h2>
<p><strong>5-Minute Rapid Track rule:</strong> Skip Slides #2, #6, #8, and #14 cleanly (they repeat foundational context covered visually on #3, #9, #10, and #13), landing squarely on the 60s live Demo Cue at Slide #13.</p>
<table>
  <thead><tr><th>Slide</th><th>Action Title</th><th>10-Min Plan</th><th>5-Min Plan</th></tr></thead>
  <tbody>{timing_rows}</tbody>
</table>

<h2>Slide-by-Slide Scripts, Meanings &amp; Examiner Q&amp;As</h2>
{"".join(slide_blocks)}
</body>
</html>"""

with open(os.path.join(SLIDES_DIR, "guide.html"), "w") as f:
    f.write(guide_html)

print("Built slides/index.html:", round(os.path.getsize(os.path.join(SLIDES_DIR, "index.html")) / 1024, 1), "KB")
print("Built slides/guide.html:", round(os.path.getsize(os.path.join(SLIDES_DIR, "guide.html")) / 1024, 1), "KB")
