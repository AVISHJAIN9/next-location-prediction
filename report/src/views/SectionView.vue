<template>
  <div v-if="sec">
    <div style="display:flex;gap:10px;align-items:center;margin-bottom:16px;flex-wrap:wrap">
      <span class="prov-badge prov-measured">S{{ sec.id }} · {{ sec.prose_words.toLocaleString() }} prose words · {{ sec.figure_count }} figures</span>
    </div>

    <MarkdownSection :markdown="sec.markdown" :figures="sec.figures" />

    <!-- Mount contextual interactive tools inside relevant sections too -->
    <SortableResultsTable v-if="sec.id === '08'" />
    <MetricExplorer v-if="sec.id === '08'" />
    <PredictionStepper v-if="sec.id === '10' || sec.id === '15'" />

    <div style="display:flex;justify-content:space-between;margin-top:36px;padding-top:18px;border-top:1px solid var(--border);gap:12px">
      <router-link v-if="prevSec" :to="`/s/${prevSec.id}`" class="nav-btn">&larr; S{{ prevSec.id }}: {{ shortTitle(prevSec.title) }}</router-link>
      <span v-else></span>
      <router-link v-if="nextSec" :to="`/s/${nextSec.id}`" class="nav-btn primary">S{{ nextSec.id }}: {{ shortTitle(nextSec.title) }} &rarr;</router-link>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import MarkdownSection from '../components/MarkdownSection.vue';
import SortableResultsTable from '../components/SortableResultsTable.vue';
import MetricExplorer from '../components/MetricExplorer.vue';
import PredictionStepper from '../components/PredictionStepper.vue';
import reportData from '../generated/reportData.json';

const route = useRoute();
const idx = computed(() => reportData.sections.findIndex(s => s.id === route.params.id));
const sec = computed(() => idx.value >= 0 ? reportData.sections[idx.value] : reportData.sections[0]);
const prevSec = computed(() => idx.value > 0 ? reportData.sections[idx.value - 1] : null);
const nextSec = computed(() => idx.value >= 0 && idx.value < reportData.sections.length - 1 ? reportData.sections[idx.value + 1] : null);

const shortTitle = (t) => t.replace(/^Section \d+:\s*/, '').slice(0, 32);
</script>
