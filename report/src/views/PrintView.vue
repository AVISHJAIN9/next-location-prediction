<template>
  <div class="md-body print-all">
    <h1>NextLoc Complete Technical Engineering Report</h1>
    <p><em>Offline Self-Contained Compilation · {{ totalWords.toLocaleString() }} Prose Words · {{ totalFigs }} Figures</em></p>

    <h2>Table of Contents</h2>
    <div class="table-scroll">
      <table>
        <thead><tr><th>Section</th><th>Title</th><th>Words</th><th>Figures</th></tr></thead>
        <tbody>
          <tr v-for="s in sections" :key="s.id">
            <td>S{{ s.id }}</td>
            <td>{{ s.title.replace(/^#\s*Section \d+:\s*/, '') }}</td>
            <td>{{ s.prose_words.toLocaleString() }}</td>
            <td>{{ s.figure_count }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-for="sec in sections" :key="sec.id" class="print-section-block" style="page-break-before: always; padding-top: 12px;">
      <MarkdownSection :markdown="sec.markdown" :figures="sec.figures" />
    </div>
  </div>
</template>

<script setup>
import MarkdownSection from '../components/MarkdownSection.vue';
import reportData from '../generated/reportData.json';
const sections = reportData.sections;
const totalWords = reportData.total_prose_words;
const totalFigs = reportData.total_figures;
</script>
