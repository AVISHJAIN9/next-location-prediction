<template>
  <div class="md-body">
    <h1>Presentation &amp; Slide-by-Slide Speaker Guide</h1>
    <blockquote>
      <strong>In one sentence:</strong> Complete walkthrough of all 15 main presentation slides and 6 backup slides running on <a href="http://localhost:5181/" target="_blank">http://localhost:5181/</a> alongside timed speaker scripts and anticipated faculty Q&amp;As.
    </blockquote>

    <div class="widget-box">
      <a href="http://localhost:5181/index.html" target="_blank" class="nav-btn primary">Open Live Slide Deck (:5181)</a>
      <a href="http://localhost:5181/guide.html" target="_blank" class="nav-btn" style="margin-left:10px">Open Standalone Presenter Cheat Sheet</a>
    </div>

    <div v-for="s in mainSlides" :key="s.num" class="widget-box" style="border-color:var(--border)">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
        <span class="prov-badge prov-measured">Slide {{ s.num }} · {{ s.timing_sec }}s (5-min: {{ s.skip_5m ? 'SKIP' : s.timing_5m_sec + 's' }})</span>
        <router-link :to="s.report_hash.replace('#', '')" class="nav-btn">Open Matching Report Section &rarr;</router-link>
      </div>
      <h2 style="margin-top:10px">{{ s.title }}</h2>
      <p><strong>What this slide shows:</strong> {{ s.shows }}</p>
      <p><strong>Why it matters:</strong> {{ s.why_matters }}</p>
      <p><strong>Read-Aloud Script:</strong> {{ s.script }}</p>
      <ul>
        <li v-for="(qa, i) in s.qas" :key="i"><strong>Q: {{ qa[0] }}</strong><br>{{ qa[1] }}</li>
      </ul>
    </div>
  </div>
</template>

<script setup>
import slidesData from '../../../slides/slides_data.json';
const mainSlides = slidesData.main || [];
</script>
