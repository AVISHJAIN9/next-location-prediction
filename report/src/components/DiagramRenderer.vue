<template>
  <div class="svg-diagram-box">
    <!-- 1. Pipeline / Architecture Multi-Box Diagrams -->
    <svg v-if="spec.type === 'pipeline'" viewBox="0 0 820 220" role="img" :aria-label="spec.alt">
      <rect width="820" height="220" rx="12" fill="var(--bg)" stroke="var(--border)" />
      <text x="20" y="30" font-size="14" font-weight="800" fill="var(--navy)">{{ spec.heading }}</text>
      <g v-for="(node, idx) in spec.nodes" :key="idx">
        <rect :x="22 + idx * nodeStep" y="58" :width="nodeWidth" height="106" rx="10"
              :fill="idx === spec.highlight ? 'var(--green-soft)' : 'var(--bg-soft)'"
              :stroke="idx === spec.highlight ? 'var(--green)' : 'var(--navy)'" stroke-width="2" />
        <text :x="22 + idx * nodeStep + nodeWidth / 2" y="92" text-anchor="middle" font-size="13" font-weight="800" fill="var(--navy)">{{ node.title }}</text>
        <text :x="22 + idx * nodeStep + nodeWidth / 2" y="116" text-anchor="middle" font-size="11.5" fill="var(--text-2)">{{ node.sub }}</text>
        <text :x="22 + idx * nodeStep + nodeWidth / 2" y="140" text-anchor="middle" font-size="11" font-weight="700" fill="var(--green-dark)">{{ node.metric }}</text>
        <path v-if="idx < spec.nodes.length - 1"
              :d="`M ${24 + idx * nodeStep + nodeWidth} 111 L ${18 + (idx + 1) * nodeStep} 111`"
              stroke="var(--green)" stroke-width="2.5" marker-end="url(#arrow)" />
      </g>
      <text x="20" y="198" font-size="11" fill="var(--text-2)">Source: {{ spec.source }}</text>
      <defs>
        <marker id="arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
          <path d="M0,0 L0,6 L7,3 z" fill="var(--green)" />
        </marker>
      </defs>
    </svg>

    <!-- 2. Split Timeline (S2 / S6 Leakage Contrast) -->
    <svg v-else-if="spec.type === 'timeline'" viewBox="0 0 820 230" role="img" :aria-label="spec.alt">
      <rect width="820" height="230" rx="12" fill="var(--bg)" stroke="var(--border)" />
      <text x="20" y="30" font-size="14" font-weight="800" fill="var(--navy)">Chronological Per-User 80/10/10 Split vs Rejected Random Split</text>
      <rect x="24" y="54" width="84" height="58" rx="6" fill="#64748b" />
      <text x="66" y="80" text-anchor="middle" font-size="12" font-weight="700" fill="#fff">Seed</text>
      <text x="66" y="98" text-anchor="middle" font-size="11" fill="#f8fafc">2,682</text>
      <rect x="114" y="54" width="440" height="58" rx="6" fill="#35495e" />
      <text x="334" y="80" text-anchor="middle" font-size="13" font-weight="700" fill="#fff">Train (80% per user · Feature Store Only)</text>
      <text x="334" y="98" text-anchor="middle" font-size="12" fill="#e2e8f0">181,666 rows</text>
      <rect x="560" y="54" width="110" height="58" rx="6" fill="#0284c7" />
      <text x="615" y="80" text-anchor="middle" font-size="12" font-weight="700" fill="#fff">Val (10%)</text>
      <text x="615" y="98" text-anchor="middle" font-size="11" fill="#fff">23,004</text>
      <rect x="676" y="54" width="118" height="58" rx="6" fill="#42b883" />
      <text x="735" y="80" text-anchor="middle" font-size="12" font-weight="800" fill="#0f172a">Test (10%)</text>
      <text x="735" y="98" text-anchor="middle" font-size="11" font-weight="700" fill="#0f172a">24,444</text>

      <rect x="24" y="138" width="770" height="50" rx="8" fill="var(--warn-bg)" stroke="var(--warn-border)" stroke-width="1.5" />
      <text x="38" y="160" font-size="12.5" font-weight="700" fill="var(--warn-text)">REJECTED ALTERNATIVE: Random Shuffle or Global User Stats</text>
      <text x="38" y="178" font-size="11.5" fill="var(--warn-text)">Mixing val/test into user_top_place drops XGBoost Acc@1 from 0.3533 to 0.2903 (-6.51 pp skew).</text>
      <text x="20" y="212" font-size="11" fill="var(--text-2)">Source: scripts/import_foursquare_subset.py &amp; ml_models/features_v3.py [measured by us]</text>
    </svg>

    <!-- 3. GRU Architecture Tensor Diagram -->
    <svg v-else-if="spec.type === 'gru'" viewBox="0 0 820 250" role="img" :aria-label="spec.alt">
      <rect width="820" height="250" rx="12" fill="var(--bg)" stroke="var(--border)" />
      <text x="20" y="30" font-size="14" font-weight="800" fill="var(--navy)">LocationGRU Exact Layer Dimensions (200,040 Total Parameters)</text>
      <rect x="24" y="50" width="175" height="44" rx="8" fill="var(--green-soft)" stroke="var(--green)" />
      <text x="111" y="70" text-anchor="middle" font-size="12" font-weight="700" fill="var(--navy)">pe: Embedding(601, 64)</text>
      <text x="111" y="86" text-anchor="middle" font-size="10.5" fill="var(--text-2)">38,464 params (pad=600)</text>

      <rect x="24" y="104" width="175" height="44" rx="8" fill="var(--bg-soft)" stroke="var(--navy)" />
      <text x="111" y="124" text-anchor="middle" font-size="12" font-weight="700" fill="var(--navy)">he: Embedding(25, 16)</text>
      <text x="111" y="140" text-anchor="middle" font-size="10.5" fill="var(--text-2)">400 params (pad=24)</text>

      <rect x="24" y="158" width="175" height="44" rx="8" fill="var(--bg-soft)" stroke="var(--navy)" />
      <text x="111" y="178" text-anchor="middle" font-size="12" font-weight="700" fill="var(--navy)">de: Embedding(8, 8)</text>
      <text x="111" y="194" text-anchor="middle" font-size="10.5" fill="var(--text-2)">64 params (pad=7)</text>

      <rect x="235" y="82" width="135" height="88" rx="10" fill="var(--bg-mute)" stroke="var(--navy)" stroke-width="1.5" />
      <text x="302" y="120" text-anchor="middle" font-size="12.5" font-weight="800" fill="var(--navy)">Concat Step</text>
      <text x="302" y="140" text-anchor="middle" font-size="12" fill="var(--green-dark)">seq_len=10 × 88d</text>

      <rect x="405" y="82" width="175" height="88" rx="10" fill="var(--green-soft)" stroke="var(--green)" stroke-width="2" />
      <text x="492" y="118" text-anchor="middle" font-size="13" font-weight="800" fill="var(--navy)">GRU(88 → 128)</text>
      <text x="492" y="138" text-anchor="middle" font-size="11" fill="var(--text-2)">83,712 params</text>
      <text x="492" y="155" text-anchor="middle" font-size="11" fill="var(--green-dark)">1-layer recurrent</text>

      <rect x="615" y="82" width="175" height="88" rx="10" fill="#35495e" />
      <text x="702" y="118" text-anchor="middle" font-size="13" font-weight="800" fill="#fff">Linear(128 → 600)</text>
      <text x="702" y="138" text-anchor="middle" font-size="11" fill="#e2e8f0">77,400 params</text>
      <text x="702" y="155" text-anchor="middle" font-size="11" fill="#4ade80">600-way softmax</text>

      <text x="20" y="232" font-size="11" fill="var(--text-2)">Source: report/src/data/a12_model_facts.json (gru_model.pt, 0.49 ms p50 forward) [measured by us]</text>
    </svg>

    <!-- 4. ER Schema Diagram (10 SQLite Tables) -->
    <svg v-else-if="spec.type === 'er'" viewBox="0 0 820 300" role="img" :aria-label="spec.alt">
      <rect width="820" height="300" rx="12" fill="var(--bg)" stroke="var(--border)" />
      <text x="20" y="28" font-size="14" font-weight="800" fill="var(--navy)">SQLite WAL Relational Schema (10 Tables · data/nextloc.db)</text>
      <g v-for="(tbl, i) in erTables" :key="tbl.name">
        <rect :x="tbl.x" :y="tbl.y" width="176" height="86" rx="8" fill="var(--bg-soft)" stroke="var(--navy)" stroke-width="1.5" />
        <rect :x="tbl.x" :y="tbl.y" width="176" height="24" rx="8" fill="#35495e" />
        <text :x="tbl.x + 10" :y="tbl.y + 16" font-size="11.5" font-weight="800" fill="#fff">{{ tbl.name }}</text>
        <text :x="tbl.x + 10" :y="tbl.y + 42" font-size="10.5" fill="var(--text)">{{ tbl.cols1 }}</text>
        <text :x="tbl.x + 10" :y="tbl.y + 58" font-size="10.5" fill="var(--text-2)">{{ tbl.cols2 }}</text>
        <text :x="tbl.x + 10" :y="tbl.y + 74" font-size="10.5" font-weight="700" fill="var(--green-dark)">{{ tbl.rows }}</text>
      </g>
      <text x="20" y="284" font-size="11" fill="var(--text-2)">Source: backend/app/models/*.py &amp; GET /health [measured by us]</text>
    </svg>

    <!-- 5. Structured Two-Column Decision / Boundary / Quadrant Diagram -->
    <svg v-else viewBox="0 0 820 240" role="img" :aria-label="spec.alt">
      <rect width="820" height="240" rx="12" fill="var(--bg)" stroke="var(--border)" />
      <text x="20" y="30" font-size="14" font-weight="800" fill="var(--navy)">{{ spec.heading }}</text>
      <g v-for="(card, i) in spec.cards" :key="i">
        <rect :x="20 + (i % 2) * 395" :y="48 + Math.floor(i / 2) * 82" width="380" height="72" rx="10"
              :fill="i === 0 ? 'var(--green-soft)' : 'var(--bg-soft)'"
              :stroke="i === 0 ? 'var(--green)' : 'var(--border)'" stroke-width="1.5" />
        <text :x="34 + (i % 2) * 395" :y="72 + Math.floor(i / 2) * 82" font-size="12.5" font-weight="800" fill="var(--navy)">{{ card.title }}</text>
        <text :x="34 + (i % 2) * 395" :y="93 + Math.floor(i / 2) * 82" font-size="11" fill="var(--text)">{{ card.detail }}</text>
        <text :x="34 + (i % 2) * 395" :y="110 + Math.floor(i / 2) * 82" font-size="10.5" font-weight="700" fill="var(--green-dark)">{{ card.tag }}</text>
      </g>
      <text x="20" y="226" font-size="11" fill="var(--text-2)">Source: {{ spec.source }}</text>
    </svg>
  </div>
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps({ figId: { type: String, required: true } });

const erTables = [
  { name: 'users', x: 20, y: 46, cols1: 'id (PK), email, name', cols2: 'external_user_id, city', rows: '2,687 rows' },
  { name: 'places', x: 215, y: 46, cols1: 'place_id (PK), city', cols2: 'category, lat, lon', rows: '640 rows' },
  { name: 'check_ins', x: 410, y: 46, cols1: 'id, user_id, place_id', cols2: 'timestamp, tz, split', rows: '233,060 rows' },
  { name: 'feature_store', x: 605, y: 46, cols1: 'entity_type, entity_id', cols2: 'split=\'train\' ONLY', rows: '12,665 rows' },
  { name: 'sessions', x: 20, y: 158, cols1: 'id, user_id', cols2: 'start_time, end_time', rows: '83,427 rows' },
  { name: 'predictions & feedback', x: 215, y: 158, cols1: 'prediction_id, version', cols2: 'top_k, is_accurate', rows: 'Runtime audit' },
  { name: 'model_metrics & drift', x: 410, y: 158, cols1: 'model_version, metric', cols2: 'PSI/TVD train baselines', rows: '7 models + bins' },
  { name: 'user_consents', x: 605, y: 158, cols1: 'user_id (FK), tracking', cols2: 'background, analytics', rows: '1 per active user' },
];

const SPECS = {
  'diag-end-to-end': {
    type: 'pipeline', highlight: 2, source: 'start_dev.sh & verify_model_accuracy.py [measured by us]',
    heading: 'End-to-End Localhost Pipeline (Ingestion → Features → 3-Way Ensemble → UI)',
    alt: 'End to end pipeline diagram',
    nodes: [
      { title: '1. Foursquare Raw', sub: '801k -> 231,796 rows', metric: '2,682 users / 600 POIs' },
      { title: '2. Feature Store', sub: 'Local TZ + 22 cols', metric: '12,665 train entries' },
      { title: '3. v3.0 Ensemble', sub: 'XGB + GRU + Markov', metric: '69.28% Acc@5' },
      { title: '4. FastAPI WAL', sub: 'Pre-warmed :8000', metric: '16.60 ms p50' },
      { title: '5. React + 3D WebGL', sub: '7 routes @ :5173', metric: '92.68 kB entry JS' },
    ],
  },
  'diag-dataset-funnel': {
    type: 'pipeline', highlight: 3, source: 'scripts/import_foursquare_subset.py [measured by us]',
    heading: 'Dataset Curation Funnel (801,131 Raw TSMC2014 Check-Ins to Clean DB Splits)',
    alt: 'Dataset curation funnel diagram',
    nodes: [
      { title: 'NYC + TKY Raw', sub: '227,428 + 573,703', metric: '801,131 check-ins' },
      { title: 'POI & User Filter', sub: '600 POIs · 2,682 IDs', metric: '231,796 curated' },
      { title: 'Initial Seed Split', sub: 'First check-in / user', metric: '2,682 seed anchors' },
      { title: 'Chronological 80/10/10', sub: 'Per-user floor cut', metric: '181,666 / 23,004 / 24,444' },
    ],
  },
  'diag-split-timeline': { type: 'timeline', alt: 'Chronological 80/10/10 timeline diagram' },
  'diag-gru-architecture': { type: 'gru', alt: 'LocationGRU layer architecture diagram' },
  'diag-er-schema': { type: 'er', alt: 'SQLite WAL 10-table ER schema' },
  'diag-feature-pipeline': {
    type: 'pipeline', highlight: 1, source: 'ml_models/features_v3.py & feature_builder.py [measured by us]',
    heading: 'Forensic Feature Construction & Tensor Split Alignment',
    alt: 'Feature extraction pipeline',
    nodes: [
      { title: 'UTC + TZ Offset', sub: 'Local hour/dow/bucket', metric: 'Fixes commute skew' },
      { title: '22 XGB Features', sub: 'min, km, <=160 km/h', metric: '-1 lag pad' },
      { title: '10-Step GRU Input', sub: '(place, hour, dow)', metric: '600 / 24 / 7 pads' },
      { title: '30 Context Keys', sub: 'FeatureBuilderResult', metric: '1.61 ms p50' },
    ],
  },
  'diag-ensemble-arch': {
    type: 'pipeline', highlight: 3, source: 'ml_models/ensemble_adapter.py:278 [measured by us]',
    heading: 'Three-Way Late Fusion Ensemble Architecture ([0.20, 0.20, 0.60])',
    alt: 'Ensemble fusion flow',
    nodes: [
      { title: 'XGBoost (0.20)', sub: '34,800 trees · 22 cols', metric: '35.00% Acc@1' },
      { title: 'LocationGRU (0.20)', sub: '200,040 params · seq=10', metric: '64.28% Acc@5' },
      { title: 'Markov+User (0.60)', sub: '0.4 Trans + 0.6 User', metric: '68.15% Acc@5' },
      { title: 'Final Ensemble', sub: '600-way sorted ranks', metric: '69.28% Acc@5' },
    ],
  },
  'diag-sequence-predict': {
    type: 'pipeline', highlight: 2, source: 'report/src/data/a09_latency_breakdown.json [measured by us]',
    heading: 'Measured 5-Hop Live /predict Execution Path (p50 = 16.60 ms without SHAP)',
    alt: 'Live predict 5-hop sequence',
    nodes: [
      { title: '1. Auth + WAL', sub: 'HS256 JWT + A/B check', metric: 'SQLite ready' },
      { title: '2. Feature Build', sub: 'DB fetch + 22 cols', metric: '1.61 ms p50' },
      { title: '3. XGBoost Trees', sub: '58 rds × 600 classes', metric: '14.47 ms p50' },
      { title: '4. GRU + Markov', sub: 'PyTorch + NumPy', metric: '0.50 ms p50' },
      { title: '5. Persist & Return', sub: 'DB log + WS notify', metric: '16.60 ms total' },
    ],
  },
  'diag-system-topology': {
    type: 'pipeline', highlight: 2, source: 'backend/app/main.py & frontend/src/App.jsx [measured by us]',
    heading: 'Localhost Process Architecture (:5173 Frontend ↔ :8000 Backend ↔ SQLite WAL)',
    alt: 'System architecture diagram',
    nodes: [
      { title: 'React 18 SPA :5173', sub: 'Lazy chunks · WebGL', metric: '92.68 kB initial' },
      { title: 'HTTP + WS Upgrade', sub: 'JWT · Abort · 600/min', metric: 'X-Process-Time-Ms' },
      { title: 'FastAPI :8000', sub: 'Pre-warmed v3_ensemble', metric: '990.3 MB RSS' },
      { title: 'SQLite WAL DB', sub: '30s busy timeout', metric: '233,060 check-ins' },
    ],
  },
  'diag-qa-pyramid': {
    type: 'pipeline', highlight: 2, source: 'docs/evidence/*.txt [measured by us]',
    heading: 'Five-Layer Automated Verification & Parity Gate Stack',
    alt: 'QA verification pyramid',
    nodes: [
      { title: '46 Backend Tests', sub: 'Auth, leakage, drift', metric: 'pytest PASS' },
      { title: '5 Frontend Tests', sub: 'Entropy & analytics', metric: 'vitest PASS' },
      { title: '24,444-Row Replay', sub: 'Full test parity', metric: '<=0.54 pp PASS' },
      { title: 'Chrome Playwright', sub: 'Desktop + Mobile', metric: '0 console errors' },
    ],
  },
  'diag-deploy-topology': {
    type: 'pipeline', highlight: 0, source: 'scripts/demo_all.sh & demo_stop.sh [measured by us]',
    heading: 'Five-Port Localhost Showcase Orchestration (Zero Cloud / Zero Containers)',
    alt: 'Local deployment ports topology',
    nodes: [
      { title: 'App UI :5173', sub: 'React 18 Vite dev', metric: 'Live interactive' },
      { title: 'API :8000', sub: 'Uvicorn v3_ensemble', metric: '/health OK' },
      { title: 'Report :5180', sub: 'Single-file Vue docs', metric: 'NextLoc_Report.html' },
      { title: 'Slides :5181', sub: 'Deck + guide.html', metric: '15 + 6 slides' },
      { title: 'Landing :5190', sub: 'Live health portal', metric: 'Polls all ports' },
    ],
  },
  'diag-ranking-vs-regression': {
    type: 'cards', source: 'report/src/data/a11_worked_examples.json [measured by us]',
    heading: 'Discrete 600-Class Ranking vs Spatial Coordinate Averaging',
    alt: 'Ranking vs regression comparison',
    cards: [
      { title: 'Spatial Regression Pitfall', detail: 'Averaging Queens Station & Midtown Station drops predictions near highway interchanges.', tag: 'Invalid empty-space coordinates' },
      { title: 'NextLoc Discrete Softmax', detail: 'Ranks candidate POIs cleanly: Train Station #23 (46.1%) > #76 (39.5%) > Stadium #4 (2.0%).', tag: 'Actionable venue probabilities' },
      { title: 'Uniform Random Guess', detail: '1 out of 600 venues gives 0.17% Acc@1 and 0.83% Acc@5 baselines.', tag: 'Hard 600-way baseline' },
      { title: 'Top-5 Ranking Utility', detail: 'Evaluating Acc@5 (69.28%) & MRR (0.5118) captures real shortlist utility.', tag: 'Measured over 24,444 test rows' },
    ],
  },
  'diag-threat-boundaries': {
    type: 'cards', source: 'docs/CLAIM_LEDGER.md & a05_error_analysis.json [measured by us]',
    heading: 'Explicit Boundary Conditions & Honest Empirical Limits',
    alt: 'Limitations and threat boundaries',
    cards: [
      { title: 'Closed 600-POI Universe', detail: 'Only 300 NYC + 300 TKY venues exist in logits; Bengaluru hits COLD START.', tag: 'No open-world hallucination' },
      { title: 'Brand-New Venue Drop', detail: 'Unvisited venues (16.05% of test) achieve 0.51% Acc@1 / 5.56% Acc@5.', tag: 'Dominance of user_freq priors' },
      { title: 'Acc@1 vs Acc@5 Tradeoff', detail: '3-Way Ensemble trails XGB+GRU by 0.09 pp on Acc@1 but gains +2.47 pp Acc@5.', tag: 'Rank-5 shortlist optimization' },
      { title: 'Interactive Demo Persistence', detail: 'Live /checkin & /privacy/my-data mutate local SQLite; db_backup restores.', tag: 'Local-first SQLite boundary' },
    ],
  },
};

const spec = computed(() => SPECS[props.figId] || {
  type: 'cards', source: 'NextLoc Verified Repository Documentation [measured by us]',
  heading: `Architectural Overview — ${props.figId.replace('diag-', '').replace(/-/g, ' ').toUpperCase()}`,
  alt: `Architecture diagram for ${props.figId}`,
  cards: [
    { title: 'Data & Feature Layer', detail: 'Train-only 12,665 feature_store rows, local timestamps, 22 exact XGB features.', tag: 'ml_models/features_v3.py' },
    { title: 'Inference & Safeguards', detail: 'Pre-warmed XGB+GRU+Markov blend, WAL 30s timeout, explicit COLD START.', tag: 'backend/app/main.py' },
    { title: 'Frontend & Governance', detail: 'Lazy React 92.68 kB entry, WebGL disposal, DPDP consent & anonymized CSV.', tag: 'frontend/src/App.jsx' },
    { title: 'Verified Quality Gates', detail: '46 pytest pass, 5 vitest pass, 24,444-row parity PASS, 0 Playwright errors.', tag: 'scripts/check_all.sh' },
  ],
});

const nodeWidth = computed(() => spec.value.nodes?.length === 4 ? 176 : 142);
const nodeStep = computed(() => spec.value.nodes?.length === 4 ? 196 : 156);
</script>
