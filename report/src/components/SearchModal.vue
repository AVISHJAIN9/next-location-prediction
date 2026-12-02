<template>
  <div v-if="isOpen" class="lightbox" @click.self="$emit('close')">
    <div class="lightbox-inner" style="width:min(680px, 92vw)">
      <div style="display:flex;gap:8px;align-items:center;margin-bottom:14px">
        <input ref="searchInput" v-model="q" placeholder="Search sections, endpoints, metrics, glossary..."
               style="flex:1;padding:10px 14px;border-radius:8px;border:1.5px solid var(--green);font-size:15px;background:var(--bg-soft);color:var(--text)" />
        <button class="nav-btn" @click="$emit('close')">Close</button>
      </div>
      <div style="max-height:60vh;overflow-y:auto;display:flex;flex-direction:column;gap:8px">
        <div v-for="hit in hits" :key="hit.id"
             @click="$emit('jump', hit.id); $emit('close')"
             style="padding:10px 14px;border-radius:8px;border:1px solid var(--border);cursor:pointer;background:var(--bg-soft)">
          <div style="font-weight:700;color:var(--navy)">S{{ hit.id }} — {{ hit.title }}</div>
          <div style="font-size:13px;color:var(--text-2);margin-top:4px">{{ hit.snippet }}</div>
        </div>
        <div v-if="hits.length === 0" style="padding:16px;color:var(--text-2)">No matching sections found.</div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, nextTick } from 'vue';
import reportData from '../generated/reportData.json';

const props = defineProps({ isOpen: Boolean });
defineEmits(['close', 'jump']);

const q = ref('');
const searchInput = ref(null);

watch(() => props.isOpen, (val) => {
  if (val) {
    q.value = '';
    nextTick(() => searchInput.value?.focus());
  }
});

const hits = computed(() => {
  const query = q.value.trim().toLowerCase();
  if (!query) {
    return reportData.sections.slice(0, 10).map(s => ({ id: s.id, title: s.title, snippet: s.summary }));
  }
  const out = [];
  for (const s of reportData.sections) {
    const idx = s.markdown.toLowerCase().indexOf(query);
    if (idx >= 0 || s.title.toLowerCase().includes(query)) {
      const start = Math.max(0, idx - 50);
      const snip = idx >= 0 ? s.markdown.slice(start, start + 140).replace(/\n+/g, ' ') : s.summary;
      out.push({ id: s.id, title: s.title, snippet: snip });
    }
  }
  return out;
});
</script>
