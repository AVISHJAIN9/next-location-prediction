<template>
  <div>
    <!-- Executive Intro (S0 Cover & TL;DR) -->
    <MarkdownSection v-if="s0" :markdown="s0.markdown" :figures="s0.figures" />

    <!-- Reading Guide & Word/Figure Index Table -->
    <div class="widget-box">
      <h2 style="margin-top:0">How to Navigate This Report (Reading Orders)</h2>
      <ul>
        <li><strong>Examiner (10 mins):</strong> S0 TL;DR → S2 Dataset Splits → S6 Ensemble → S8 Benchmarks → S9 Error Cuts → S15 Live App → S24 Viva Q&amp;As.</li>
        <li><strong>ML Engineer (15 mins):</strong> S5 Forensic Features → S6 Architectures → S7 Parity Audit → S10 Calibration &amp; TreeSHAP.</li>
        <li><strong>Full-Stack Developer (15 mins):</strong> S11 Schema → S12 Backend WAL → S13 React/WebGL → S15 Website Page-by-Page → S16 SLA Profiling.</li>
      </ul>

      <h3>Complete Section Table of Contents, Word Counts &amp; Figures</h3>
      <div class="table-scroll">
        <table>
          <thead>
            <tr><th>ID</th><th>Section Title</th><th>Prose Words</th><th>Figures</th><th>Required Blocks</th></tr>
          </thead>
          <tbody>
            <tr v-for="sec in sections" :key="sec.id">
              <td><router-link :to="`/s/${sec.id}`" style="font-weight:700;color:var(--green-dark)">S{{ sec.id }}</router-link></td>
              <td><router-link :to="`/s/${sec.id}`" style="color:var(--text);text-decoration:none">{{ sec.title.replace(/^#\s*Section \d+:\s*/, '') }}</router-link></td>
              <td>{{ sec.prose_words.toLocaleString() }}</td>
              <td>{{ sec.figure_count }}</td>
              <td>{{ sec.has_required_blocks ? '✓ Complete' : 'Check' }}</td>
            </tr>
            <tr style="font-weight:800;background:var(--green-soft)">
              <td colspan="2">Total Compiled Report</td>
              <td>{{ totalWords.toLocaleString() }}</td>
              <td>{{ totalFigs }}</td>
              <td>Offline Self-Contained</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Interactive Offline Demonstrators on Cover Page -->
    <SortableResultsTable />
    <MetricExplorer />
    <PredictionStepper />
  </div>
</template>

<script setup>
import MarkdownSection from '../components/MarkdownSection.vue';
import SortableResultsTable from '../components/SortableResultsTable.vue';
import MetricExplorer from '../components/MetricExplorer.vue';
import PredictionStepper from '../components/PredictionStepper.vue';
import reportData from '../generated/reportData.json';

const sections = reportData.sections;
const s0 = sections.find(s => s.id === '00');
const totalWords = reportData.total_prose_words;
const totalFigs = reportData.total_figures;
</script>
