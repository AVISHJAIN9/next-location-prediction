<template>
  <div class="svg-chart-box" @mouseleave="tip = null">
    <div v-if="tip" class="chart-tip">{{ tip }}</div>

    <!-- A01: City Population -->
    <svg v-if="figId === 'chart-a01-cities'" viewBox="0 0 740 250" role="img" aria-label="Curated NYC vs Tokyo population bar chart">
      <rect width="740" height="250" rx="10" fill="var(--bg)" stroke="var(--border)" />
      <text x="18" y="28" font-size="13.5" font-weight="800" fill="var(--navy)">A1: Curated Corpus Distribution by City [measured by us]</text>
      <g v-for="(row, i) in a01Bars" :key="row.label">
        <text x="18" :y="72 + i * 52" font-size="12.5" font-weight="700" fill="var(--text)">{{ row.label }}</text>
        <rect x="200" :y="54 + i * 52" :width="row.w" height="26" rx="6" :fill="row.color"
              @mouseenter="tip = `${row.label}: ${row.val} (${row.sub})`" />
        <text :x="208 + row.w" :y="72 + i * 52" font-size="12" font-weight="700" fill="var(--navy)">{{ row.val }}</text>
      </g>
      <text x="18" y="232" font-size="11" fill="var(--text-2)">Source: report/src/data/a01_dataset_profile.json · Full 231,796 curated check-ins</text>
    </svg>

    <!-- A02: Hourly Profile -->
    <svg v-else-if="figId === 'chart-a02-hourly'" viewBox="0 0 740 270" role="img" aria-label="Local hour check-in percentage NYC vs Tokyo">
      <rect width="740" height="270" rx="10" fill="var(--bg)" stroke="var(--border)" />
      <text x="18" y="28" font-size="13.5" font-weight="800" fill="var(--navy)">A2: Local-Hour Distribution (% of city check-ins, Hours 0–23) [measured by us]</text>
      <g v-for="h in 24" :key="h">
        <rect :x="44 + (h - 1) * 28" :y="215 - nycHourH(h - 1)" width="11" :height="nycHourH(h - 1)" fill="#3b82f6"
              @mouseenter="tip = `Hour ${h-1}:00 Local — NYC: ${nycHourPct[h-1]}% | TKY: ${tkyHourPct[h-1]}%`" />
        <rect :x="56 + (h - 1) * 28" :y="215 - tkyHourH(h - 1)" width="11" :height="tkyHourH(h - 1)" fill="#42b883"
              @mouseenter="tip = `Hour ${h-1}:00 Local — NYC: ${nycHourPct[h-1]}% | TKY: ${tkyHourPct[h-1]}%`" />
        <text v-if="(h - 1) % 3 === 0" :x="54 + (h - 1) * 28" y="232" text-anchor="middle" font-size="10" fill="var(--text-2)">{{ h - 1 }}h</text>
      </g>
      <rect x="490" y="14" width="12" height="12" fill="#3b82f6" /><text x="506" y="24" font-size="11" fill="var(--text)">NYC (23.15% wknd)</text>
      <rect x="615" y="14" width="12" height="12" fill="#42b883" /><text x="631" y="24" font-size="11" fill="var(--text)">TKY (29.60% wknd)</text>
      <text x="18" y="255" font-size="11" fill="var(--text-2)">Source: report/src/data/a02_temporal_patterns.json (local time = UTC + tzOffset)</text>
    </svg>

    <!-- A03: Revisit Structure -->
    <svg v-else-if="figId === 'chart-a03-revisit'" viewBox="0 0 740 220" role="img" aria-label="Test revisit breakdown and oracle ceiling">
      <rect width="740" height="220" rx="10" fill="var(--bg)" stroke="var(--border)" />
      <text x="18" y="28" font-size="13.5" font-weight="800" fill="var(--navy)">A3: Test Split Revisit Shares &amp; 82.81% Oracle History Ceiling (N=24,444) [measured by us]</text>
      <rect x="24" y="64" width="168" height="58" fill="#35495e" @mouseenter="tip = 'Immediate Same-Place Repeat: 24.33% (5,948 rows)'" />
      <rect x="192" y="64" width="412" height="58" fill="#42b883" @mouseenter="tip = 'Prior Revisit (Other Place): 59.61% (14,572 rows)'" />
      <rect x="604" y="64" width="112" height="58" fill="#f59e0b" @mouseenter="tip = 'Brand-new Place vs History: 16.05% (3,924 rows)'" />
      <text x="108" y="98" text-anchor="middle" font-size="12" font-weight="800" fill="#fff">Same 24.3%</text>
      <text x="398" y="98" text-anchor="middle" font-size="13" font-weight="800" fill="#0f172a">Prior Revisit 59.6%</text>
      <text x="660" y="98" text-anchor="middle" font-size="11.5" font-weight="800" fill="#0f172a">New 16.1%</text>
      <text x="24" y="156" font-size="13" font-weight="700" fill="var(--green-dark)">In-Train Oracle Ceiling: 82.81% (20,242 / 24,444 test rows appeared in train+seed)</text>
      <text x="24" y="198" font-size="11" fill="var(--text-2)">Source: report/src/data/a03_revisit_analysis.json (full 24,444 test transitions)</text>
    </svg>

    <!-- A04: Acc@K Curves -->
    <svg v-else-if="figId === 'chart-a04-acck'" viewBox="0 0 740 310" role="img" aria-label="Acc@K curve for all 7 models from K=1 to K=20">
      <rect width="740" height="310" rx="10" fill="var(--bg)" stroke="var(--border)" />
      <text x="18" y="26" font-size="13.5" font-weight="800" fill="var(--navy)">A4: Full Test Split Acc@K Curves (K = 1 to 20, N=24,444) [measured by us]</text>
      <line x1="55" y1="255" x2="710" y2="255" stroke="var(--border)" />
      <line x1="55" y1="45" x2="55" y2="255" stroke="var(--border)" />
      <g v-for="m in accCurves" :key="m.name">
        <polyline fill="none" :stroke="m.color" :stroke-width="m.width" :points="m.pts"
                  @mouseenter="tip = `${m.name}: Acc@1=${m.acc1}, Acc@5=${m.acc5}, Acc@10=${m.acc10}, MRR=${m.mrr}`" />
      </g>
      <g v-for="(m, idx) in accCurves" :key="'leg'+idx">
        <line :x1="65 + (idx % 4) * 165" :y1="274 + Math.floor(idx / 4) * 18" :x2="83 + (idx % 4) * 165" :y2="274 + Math.floor(idx / 4) * 18" :stroke="m.color" stroke-width="3" />
        <text :x="88 + (idx % 4) * 165" :y="278 + Math.floor(idx / 4) * 18" font-size="10.5" font-weight="700" fill="var(--text)">{{ m.name }}</text>
      </g>
      <text x="18" y="60" font-size="10.5" fill="var(--text-2)">86%</text>
      <text x="18" y="155" font-size="10.5" fill="var(--text-2)">55%</text>
      <text x="18" y="255" font-size="10.5" fill="var(--text-2)">25%</text>
      <text x="58" y="268" font-size="10" fill="var(--text-2)">K=1</text>
      <text x="380" y="268" font-size="10" fill="var(--text-2)">K=10</text>
      <text x="688" y="268" font-size="10" fill="var(--text-2)">K=20</text>
    </svg>

    <!-- A05: Stratified Error Analysis -->
    <svg v-else-if="figId === 'chart-a05-error'" viewBox="0 0 740 310" role="img" aria-label="Stratified accuracy by city, novelty, and quartile">
      <rect width="740" height="310" rx="10" fill="var(--bg)" stroke="var(--border)" />
      <text x="18" y="26" font-size="13.5" font-weight="800" fill="var(--navy)">A5: Ensemble Acc@1 vs Acc@5 Stratified Slices (N=24,444) [measured by us]</text>
      <g v-for="(s, i) in a05Slices" :key="s.label">
        <text x="18" :y="64 + i * 24" font-size="11.5" font-weight="700" fill="var(--text)">{{ s.label }}</text>
        <rect x="210" :y="52 + i * 24" :width="s.a5 * 4.2" height="14" rx="3" fill="#42b883"
              @mouseenter="tip = `${s.label} (${s.n} rows): Acc@1 = ${s.a1}%, Acc@5 = ${s.a5}%`" />
        <rect x="210" :y="52 + i * 24" :width="s.a1 * 4.2" height="14" rx="3" fill="#35495e"
              @mouseenter="tip = `${s.label} (${s.n} rows): Acc@1 = ${s.a1}%, Acc@5 = ${s.a5}%`" />
        <text :x="218 + s.a5 * 4.2" :y="64 + i * 24" font-size="11" font-weight="700" fill="var(--navy)">{{ s.a1 }}% / {{ s.a5 }}%</text>
      </g>
      <text x="18" y="294" font-size="11" fill="var(--text-2)">Navy bar = Acc@1 · Green bar = Acc@5 · Source: report/src/data/a05_error_analysis.json</text>
    </svg>

    <!-- A06: Calibration Reliability Curve -->
    <svg v-else-if="figId === 'chart-a06-calibration'" viewBox="0 0 740 290" role="img" aria-label="Reliability calibration diagram ECE 0.0562">
      <rect width="740" height="290" rx="10" fill="var(--bg)" stroke="var(--border)" />
      <text x="18" y="26" font-size="13.5" font-weight="800" fill="var(--navy)">A6: Ten-Bin Reliability Curve (ECE = 0.0562, N=24,444) [measured by us]</text>
      <line x1="65" y1="240" x2="680" y2="240" stroke="var(--border)" />
      <line x1="65" y1="45" x2="65" y2="240" stroke="var(--border)" />
      <line x1="65" y1="240" x2="680" y2="45" stroke="#94a3b8" stroke-dasharray="6 4" stroke-width="1.5" />
      <polyline fill="none" stroke="#42b883" stroke-width="3.5" :points="calPoints" />
      <g v-for="(b, i) in a06.bins" :key="i">
        <circle :cx="65 + b.avg_confidence * 615" :cy="240 - b.empirical_accuracy * 195" r="6" fill="#35495e" stroke="#42b883" stroke-width="2"
                @mouseenter="tip = `Bin ${b.bin_range} (n=${b.count}): Pred ${(b.avg_confidence*100).toFixed(1)}% vs Actual ${(b.empirical_accuracy*100).toFixed(1)}%`" />
      </g>
      <text x="18" y="275" font-size="11" fill="var(--text-2)">Dashed line = perfect calibration · Green curve above diagonal shows mild under-confidence (a06_calibration.json)</text>
    </svg>

    <!-- A07: XGBoost Feature Gain -->
    <svg v-else-if="figId === 'chart-a07-gain'" viewBox="0 0 740 310" role="img" aria-label="Top XGBoost split gains">
      <rect width="740" height="310" rx="10" fill="var(--bg)" stroke="var(--border)" />
      <text x="18" y="26" font-size="13.5" font-weight="800" fill="var(--navy)">A7: XGBoost Top Split Gains Across 34,800 Trees [measured by us]</text>
      <g v-for="(f, i) in topGains" :key="f.feature">
        <text x="18" :y="60 + i * 23" font-size="11.5" font-weight="700" fill="var(--text)">{{ f.feature }}</text>
        <rect x="200" :y="48 + i * 23" :width="f.gain * 21" height="15" rx="4" fill="#42b883"
              @mouseenter="tip = `${f.feature}: Gain ${f.gain} (${f.unit})`" />
        <text :x="208 + f.gain * 21" :y="60 + i * 23" font-size="11" font-weight="700" fill="var(--navy)">{{ f.gain }}</text>
      </g>
      <text x="18" y="295" font-size="11" fill="var(--text-2)">Source: report/src/data/a07_feature_importance_markov.json</text>
    </svg>

    <!-- A08: Weight Sensitivity Heatmap -->
    <svg v-else-if="figId === 'chart-a08-weights'" viewBox="0 0 740 270" role="img" aria-label="Validation weight simplex sensitivity grid">
      <rect width="740" height="270" rx="10" fill="var(--bg)" stroke="var(--border)" />
      <text x="18" y="26" font-size="13.5" font-weight="800" fill="var(--navy)">A8: Validation Acc@5 Weight Sensitivity (N=23,004 · Analysis Only) [measured by us]</text>
      <g v-for="(pt, i) in weightSlice" :key="i">
        <rect :x="24 + (i % 6) * 116" :y="48 + Math.floor(i / 6) * 64" width="108" height="54" rx="8"
              :fill="pt.is_delivered ? '#42b883' : (pt.acc_5 >= 0.695 ? '#ecfdf5' : 'var(--bg-soft)')"
              :stroke="pt.is_delivered ? '#35495e' : 'var(--border)'" :stroke-width="pt.is_delivered ? 2.5 : 1"
              @mouseenter="tip = `XGB ${pt.w_xgb} / GRU ${pt.w_gru} / M+U ${pt.w_mu}: Val Acc@5 = ${(pt.acc_5*100).toFixed(2)}%`" />
        <text :x="78 + (i % 6) * 116" :y="72 + Math.floor(i / 6) * 64" text-anchor="middle" font-size="11" font-weight="700" fill="var(--navy)">
          {{ pt.w_xgb }}/{{ pt.w_gru }}/{{ pt.w_mu }}
        </text>
        <text :x="78 + (i % 6) * 116" :y="90 + Math.floor(i / 6) * 64" text-anchor="middle" font-size="12" font-weight="800" fill="var(--green-dark)">
          {{ (pt.acc_5 * 100).toFixed(2) }}%
        </text>
      </g>
      <text x="18" y="255" font-size="11" fill="var(--text-2)">Highlighted cell [0.2/0.2/0.6] delivers 69.90% Val Acc@5 vs grid max 69.91% at [0.2/0.3/0.5] (does not tune on test).</text>
    </svg>

    <!-- A09: Latency Breakdown (Default Fallback Chart if matched) -->
    <svg v-else viewBox="0 0 740 270" role="img" aria-label="Component inference latency breakdown">
      <rect width="740" height="270" rx="10" fill="var(--bg)" stroke="var(--border)" />
      <text x="18" y="26" font-size="13.5" font-weight="800" fill="var(--navy)">A9: Warm Inference Component Latency (100 Calls · p50 ms) [measured by us]</text>
      <g v-for="(c, i) in latencyRows" :key="c.name">
        <text x="18" :y="64 + i * 32" font-size="12" font-weight="700" fill="var(--text)">{{ c.name }}</text>
        <rect x="230" :y="48 + i * 32" :width="Math.max(c.ms * 1.9, 6)" height="18" rx="4" :fill="c.color"
              @mouseenter="tip = `${c.name}: ${c.ms} ms p50`" />
        <text :x="240 + Math.max(c.ms * 1.9, 6)" :y="62 + i * 32" font-size="11.5" font-weight="700" fill="var(--navy)">{{ c.ms }} ms</text>
      </g>
      <text x="18" y="252" font-size="11" fill="var(--text-2)">Source: report/src/data/a09_latency_breakdown.json (Cold load 417.29 ms · Peak RSS 990.3 MB)</text>
    </svg>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue';
import a01 from '../data/a01_dataset_profile.json';
import a02 from '../data/a02_temporal_patterns.json';
import a04 from '../data/a04_acck_curves.json';
import a05 from '../data/a05_error_analysis.json';
import a06 from '../data/a06_calibration.json';
import a07 from '../data/a07_feature_importance_markov.json';
import a08 from '../data/a08_weight_sensitivity.json';
import a09 from '../data/a09_latency_breakdown.json';

const props = defineProps({ figId: { type: String, required: true } });
const tip = ref(null);

const a01Bars = [
  { label: 'NYC (651 users · 300 POIs)', val: '35,577 (15.35%)', w: 92, color: '#3b82f6', sub: 'median 25.0 visits/user' },
  { label: 'Tokyo (2,031 users · 300 POIs)', val: '196,219 (84.65%)', w: 410, color: '#42b883', sub: 'median 62.0 visits/user' },
  { label: 'Total Curated Corpus', val: '231,796 check-ins', w: 485, color: '#35495e', sub: '2,682 users · 70 active categories' },
];

const nycHourPct = (a02.per_city?.NYC?.hour_of_day || []).map(x => x.pct);
const tkyHourPct = (a02.per_city?.TKY?.hour_of_day || []).map(x => x.pct);
const maxH = Math.max(...nycHourPct, ...tkyHourPct, 10);
const nycHourH = (idx) => ((nycHourPct[idx] || 0) / maxH) * 155;
const tkyHourH = (idx) => ((tkyHourPct[idx] || 0) / maxH) * 155;

const PAL = ['#94a3b8', '#cbd5e1', '#0ea5e9', '#f59e0b', '#8b5cf6', '#35495e', '#42b883'];
const accCurves = computed(() => a04.models.map((m, i) => {
  const pts = m.curve_k1_to_20.map(pt => {
    const x = 65 + ((pt.k - 1) / 19) * 630;
    const y = 250 - ((pt.acc - 0.22) / 0.66) * 200;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  return {
    name: m.model,
    color: PAL[i % PAL.length],
    width: m.model.includes('Ens(+') ? 4 : 2.2,
    pts,
    acc1: (m.measured.acc_1 * 100).toFixed(2) + '%',
    acc5: (m.measured.acc_5 * 100).toFixed(2) + '%',
    acc10: (m.measured.acc_10 * 100).toFixed(2) + '%',
    mrr: m.measured.mrr.toFixed(4),
  };
}));

const a05Slices = [
  ...a05.cuts.city.rows,
  ...a05.cuts.novelty.rows,
  ...a05.cuts.activity_quartile.rows,
].map(r => ({ label: r.bucket, n: r.count, a1: r.acc_1_pct, a5: r.acc_5_pct }));

const calPoints = computed(() => a06.bins.map(b =>
  `${(65 + b.avg_confidence * 615).toFixed(1)},${(240 - b.empirical_accuracy * 195).toFixed(1)}`
).join(' '));

const topGains = a07.xgboost_top15_gain.slice(0, 10);
const weightSlice = a08.grid.filter(g => g.acc_5 >= 0.688).slice(0, 18);

const latencyRows = [
  { name: 'Feature Build (22 cols + seq)', ms: a09.components.feature_build.p50_ms, color: '#0ea5e9' },
  { name: 'XGBoost (34,800 trees)', ms: a09.components.xgboost_predict.p50_ms, color: '#35495e' },
  { name: 'GRU + Markov Blend', ms: +(a09.components.gru_forward.p50_ms + a09.components.markov_user_lookup.p50_ms).toFixed(2), color: '#8b5cf6' },
  { name: 'Total (No SHAP · Standard)', ms: a09.components.total_without_shap.p50_ms, color: '#42b883' },
  { name: 'Total With TreeSHAP On-Demand', ms: a09.components.total_with_shap.p50_ms, color: '#f59e0b' },
];
</script>

<style scoped>
.svg-chart-box { position: relative; }
.chart-tip {
  position: sticky; top: 8px; display: inline-block; margin-bottom: 8px;
  padding: 6px 12px; border-radius: 8px; background: #0f172a; color: #f8fafc;
  font-size: 12.5px; font-weight: 700; border: 1px solid #42b883;
}
</style>
