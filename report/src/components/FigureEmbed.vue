<template>
  <figure class="fig-card" :id="figId">
    <div v-if="imgSrc" @click="zoomed = true">
      <img :src="imgSrc" :alt="caption" />
    </div>
    <div v-else-if="figId.startsWith('chart-')" @click="zoomed = true">
      <ChartRenderer :figId="figId" />
    </div>
    <div v-else @click="zoomed = true">
      <DiagramRenderer :figId="figId" />
    </div>

    <figcaption class="fig-cap">
      <span><strong>Figure {{ num || '' }}:</strong> {{ caption }}</span>
      <span class="prov-badge prov-measured">✓ measured by us</span>
    </figcaption>

    <div v-if="zoomed" class="lightbox" @click.self="zoomed = false">
      <div class="lightbox-inner">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;gap:16px">
          <strong>Figure {{ num || '' }}: {{ caption }}</strong>
          <button class="nav-btn" @click="zoomed = false">Close (Esc)</button>
        </div>
        <img v-if="imgSrc" :src="imgSrc" :alt="caption" style="max-width:88vw;max-height:78vh;cursor:default" />
        <ChartRenderer v-else-if="figId.startsWith('chart-')" :figId="figId" style="min-width:680px" />
        <DiagramRenderer v-else :figId="figId" style="min-width:680px" />
      </div>
    </div>
  </figure>
</template>

<script setup>
import { ref, computed } from 'vue';
import ChartRenderer from './ChartRenderer.vue';
import DiagramRenderer from './DiagramRenderer.vue';

import scLogin from '../assets/screenshots/login.webp';
import scReg from '../assets/screenshots/register.webp';
import scPredNyc from '../assets/screenshots/predict_nyc.webp';
import scPredTky from '../assets/screenshots/predict_tky.webp';
import scPredCold from '../assets/screenshots/predict_coldstart.webp';
import scPredMob from '../assets/screenshots/predict_mobile.webp';
import scMapNyc from '../assets/screenshots/map_nyc.webp';
import scMapMob from '../assets/screenshots/map_mobile.webp';
import scIns from '../assets/screenshots/insights.webp';
import scDashBench from '../assets/screenshots/dashboard_benchmarks.webp';
import scDashTel from '../assets/screenshots/dashboard_telemetry.webp';
import scDashOps from '../assets/screenshots/dashboard_ops.webp';
import scDashDrift from '../assets/screenshots/dashboard_drift.webp';
import scPriv from '../assets/screenshots/privacy.webp';

const props = defineProps({
  figId: { type: String, required: true },
  caption: { type: String, default: '' },
  num: { type: [Number, String], default: '' },
});

const zoomed = ref(false);

const SCREENSHOTS = {
  'sc-login': scLogin,
  'sc-register': scReg,
  'sc-predict-nyc': scPredNyc,
  'sc-predict-tky': scPredTky,
  'sc-predict-cold': scPredCold,
  'sc-predict-mobile': scPredMob,
  'sc-map-nyc': scMapNyc,
  'sc-map-mobile': scMapMob,
  'sc-insights': scIns,
  'sc-dash-bench': scDashBench,
  'sc-dash-tel': scDashTel,
  'sc-dash-ops': scDashOps,
  'sc-dash-drift': scDashDrift,
  'sc-privacy': scPriv,
};

const imgSrc = computed(() => SCREENSHOTS[props.figId] || null);
</script>
