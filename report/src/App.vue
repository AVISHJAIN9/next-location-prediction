<template>
  <div>
    <div class="top-progress" :style="{ width: progressPct + '%' }"></div>

    <header class="topbar">
      <div style="display:flex;align-items:center;gap:10px">
        <button class="nav-btn mobile-menu-btn" @click="mobileNav = !mobileNav" aria-label="Menu">☰</button>
        <router-link to="/" class="brand">
          <span class="brand-dot"></span>
          <span>NextLoc Technical Report</span>
        </router-link>
      </div>

      <div class="topbar-actions">
        <button class="nav-btn" @click="searchOpen = true" title="Search (/)">🔍 Search (/)</button>
        <router-link to="/s/15" class="nav-btn">Website Guide (S15)</router-link>
        <router-link to="/presentation" class="nav-btn">Speaker Guide</router-link>
        <a href="http://localhost:5181/" target="_blank" class="nav-btn primary">15-Slide Deck &rarr;</a>
        <button class="nav-btn" @click="toggleTheme" :aria-label="'Toggle theme'">{{ isDark ? '☀ Light' : '🌙 Dark' }}</button>
      </div>
    </header>

    <div class="shell">
      <aside class="sidebar" :class="{ open: mobileNav }">
        <div class="sidebar-group">Overview &amp; Data</div>
        <router-link to="/" class="sb-link" @click="mobileNav=false">
          <span>Cover &amp; Interactive ToC</span><span class="sb-meta">{{ totalWords.toLocaleString() }}w</span>
        </router-link>
        <router-link v-for="s in sideGroups.foundations" :key="s.id" :to="`/s/${s.id}`" class="sb-link" @click="mobileNav=false">
          <span>S{{ s.id }} · {{ cleanLabel(s.title) }}</span><span class="sb-meta">{{ s.prose_words }}w</span>
        </router-link>

        <div class="sidebar-group">Models &amp; Evaluation</div>
        <router-link v-for="s in sideGroups.models" :key="s.id" :to="`/s/${s.id}`" class="sb-link" @click="mobileNav=false">
          <span>S{{ s.id }} · {{ cleanLabel(s.title) }}</span><span class="sb-meta">{{ s.prose_words }}w</span>
        </router-link>

        <div class="sidebar-group">System &amp; Website Guide</div>
        <router-link v-for="s in sideGroups.system" :key="s.id" :to="`/s/${s.id}`" class="sb-link" @click="mobileNav=false">
          <span>S{{ s.id }} · {{ cleanLabel(s.title) }}</span><span class="sb-meta">{{ s.prose_words }}w</span>
        </router-link>

        <div class="sidebar-group">Governance &amp; Reference</div>
        <router-link v-for="s in sideGroups.refs" :key="s.id" :to="`/s/${s.id}`" class="sb-link" @click="mobileNav=false">
          <span>S{{ s.id }} · {{ cleanLabel(s.title) }}</span><span class="sb-meta">{{ s.prose_words }}w</span>
        </router-link>
        <router-link to="/presentation" class="sb-link" @click="mobileNav=false">
          <span>Slides &amp; Speaker Guide</span><span class="sb-meta">15+6</span>
        </router-link>
      </aside>

      <main class="main-wrap">
        <article class="prose-col">
          <router-view />
        </article>

        <aside v-if="activeHeadings.length" class="toc-rail" aria-label="On this page">
          <h4>On This Page</h4>
          <a v-for="h in activeHeadings" :key="h.slug"
             href="javascript:void(0)"
             :class="{ active: activeSlug === h.slug }"
             :style="{ paddingLeft: h.level === 3 ? '12px' : '0' }"
             @click="scrollToHeading(h.slug)">
            {{ h.text }}
          </a>
        </aside>
      </main>
    </div>

    <button v-show="showTop" class="back-top" @click="scrollToTop" title="Back to top">&uarr;</button>
    <SearchModal :isOpen="searchOpen" @close="searchOpen = false" @jump="id => $router.push(`/s/${id}`)" />
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import reportData from './generated/reportData.json';
import SearchModal from './components/SearchModal.vue';

const route = useRoute();
const router = useRouter();
const searchOpen = ref(false);
const mobileNav = ref(false);
const isDark = ref(document.documentElement.getAttribute('data-theme') === 'dark');
const progressPct = ref(0);
const showTop = ref(false);
const activeSlug = ref('');

const sections = reportData.sections;
const totalWords = reportData.total_prose_words;

const sideGroups = {
  foundations: sections.filter(s => ['00', '01', '02', '03', '04'].includes(s.id)),
  models: sections.filter(s => ['05', '06', '07', '08', '09', '10'].includes(s.id)),
  system: sections.filter(s => ['11', '12', '13', '14', '15', '16', '17', '18'].includes(s.id)),
  refs: sections.filter(s => ['19', '20', '21', '22', '23', '24', '25'].includes(s.id)),
};

const activeHeadings = computed(() => {
  const id = route.path === '/' ? '00' : route.params.id;
  const s = sections.find(x => x.id === id);
  return s ? s.headings : [];
});

const cleanLabel = (t) => t.replace(/^(NextLoc:\s*|Section \d+:\s*)/, '').split('(')[0].trim().slice(0, 26);

const toggleTheme = () => {
  isDark.value = !isDark.value;
  document.documentElement.setAttribute('data-theme', isDark.value ? 'dark' : 'light');
  try { localStorage.setItem('nextloc_report_theme', isDark.value ? 'dark' : 'light'); } catch {}
};

const scrollToHeading = (slug) => {
  const el = document.getElementById(slug);
  if (el) el.scrollIntoView({ behavior: 'smooth' });
};
const scrollToTop = () => window.scrollTo({ top: 0, behavior: 'smooth' });

const onScroll = () => {
  const docH = document.documentElement.scrollHeight - window.innerHeight;
  progressPct.value = docH > 0 ? Math.min(100, Math.round((window.scrollY / docH) * 100)) : 0;
  showTop.value = window.scrollY > 360;

  // Scroll-spy active heading
  for (const h of [...activeHeadings.value].reverse()) {
    const el = document.getElementById(h.slug);
    if (el && el.getBoundingClientRect().top <= 120) {
      activeSlug.value = h.slug;
      break;
    }
  }
};

const onKey = (e) => {
  if (e.key === '/' && !searchOpen.value && !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) {
    e.preventDefault();
    searchOpen.value = true;
  } else if (e.key === 'Escape') {
    searchOpen.value = false;
  }
};

onMounted(() => {
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('keydown', onKey);
});
onUnmounted(() => {
  window.removeEventListener('scroll', onScroll);
  window.removeEventListener('keydown', onKey);
});
</script>
