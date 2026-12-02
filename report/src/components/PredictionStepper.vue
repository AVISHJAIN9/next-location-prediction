<template>
  <div class="widget-box">
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px">
      <h4 style="margin:0">Offline Prediction Walkthrough Stepper (Real Trace from A11)</h4>
      <div style="display:flex;gap:6px">
        <button v-for="(ex, i) in examples" :key="ex.user" class="nav-btn"
                :class="{ primary: exIdx === i }"
                @click="exIdx = i; step = 0">
          {{ ex.city }} ({{ ex.user }})
        </button>
      </div>
    </div>

    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px">
      <button v-for="(lbl, i) in STEPS" :key="i" class="nav-btn"
              :class="{ primary: step === i }"
              @click="step = i">
        {{ i + 1 }}. {{ lbl }}
      </button>
    </div>

    <div v-if="curr" style="background:var(--bg);padding:14px;border-radius:10px;border:1px solid var(--border)">
      <div v-if="step === 0">
        <strong>Step 1 — Recent 10 Chronological Check-Ins ({{ curr.user }}, {{ curr.city }}):</strong>
        <ul>
          <li v-for="v in curr.last_10_visits" :key="v.step">
            #{{ v.step }}: <strong>{{ v.name }}</strong> ({{ v.category }}) · {{ v.timestamp_utc }} UTC · ({{ v.lat }}, {{ v.lon }})
          </li>
        </ul>
      </div>

      <div v-else-if="step === 1">
        <strong>Step 2 — Exact 22 Feature Inputs Fed Into xgb_model.ubj:</strong>
        <div class="table-scroll">
          <table>
            <thead><tr><th>#</th><th>Feature Name</th><th>Value</th><th>Unit</th></tr></thead>
            <tbody>
              <tr v-for="f in curr.features_22.slice(0, 11)" :key="f.name">
                <td>{{ f.index + 1 }}</td><td><code>{{ f.name }}</code></td><td>{{ f.value }}</td><td>{{ f.unit }}</td>
              </tr>
              <tr v-for="f in curr.features_22.slice(11)" :key="f.name">
                <td>{{ f.index + 1 }}</td><td><code>{{ f.name }}</code></td><td>{{ f.value }}</td><td>{{ f.unit }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div v-else-if="step === 2">
        <strong>Step 3 — Individual Branch Top-5 Outputs (Prior to Weighting):</strong>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin-top:8px">
          <div v-for="branch in ['XGBoost', 'GRU', 'Markov+User']" :key="branch"
               style="padding:10px;border:1px solid var(--border);border-radius:8px;background:var(--bg-soft)">
            <strong>{{ branch }} Top-3</strong>
            <ol style="margin:6px 0 0;padding-left:18px;font-size:13px">
              <li v-for="item in curr.model_outputs_top5[branch].slice(0, 3)" :key="item.place_idx">
                {{ item.name }}: <strong>{{ (item.prob * 100).toFixed(1) }}%</strong>
              </li>
            </ol>
          </div>
        </div>
      </div>

      <div v-else-if="step === 3">
        <strong>Step 4 — Convex Blend 0.20·XGB + 0.20·GRU + 0.60·Markov+User:</strong>
        <ol style="margin-top:8px">
          <li v-for="item in curr.model_outputs_top5.Ensemble" :key="item.place_idx">
            Rank #{{ item.rank }}: <strong>{{ item.name }}</strong> — <strong>{{ (item.prob * 100).toFixed(2) }}%</strong> probability
          </li>
        </ol>
        <p style="margin-bottom:0"><strong>Actual Held-Out Ground Truth:</strong> {{ curr.actual_next_visit.name }} ({{ curr.actual_next_visit.timestamp_utc }} UTC) · Placed cleanly at <strong>Ensemble Rank #{{ curr.actual_next_visit.ensemble_rank }}</strong>!</p>
      </div>

      <div v-else>
        <strong>Step 5 — XGBoost Rank-1 TreeSHAP Log-Odds Drivers (+209.37 ms On Demand):</strong>
        <ul>
          <li v-for="c in curr.top1_xgboost_contributions" :key="c.feature">
            <code>{{ c.feature }}</code> (val={{ c.value }}): <strong :style="{ color: c.contribution_logodds >= 0 ? 'var(--green-dark)' : 'var(--warn-text)' }">
              {{ c.contribution_logodds >= 0 ? '+' : '' }}{{ c.contribution_logodds }} log-odds
            </strong>
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue';
import a11 from '../data/a11_worked_examples.json';

const examples = a11.examples || [];
const exIdx = ref(0);
const step = ref(0);
const STEPS = ['History (10)', '22 Features', '3 Models', 'Ensemble & Outcome', 'SHAP Drivers'];
const curr = computed(() => examples[exIdx.value]);
</script>
