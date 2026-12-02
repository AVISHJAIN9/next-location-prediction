<template>
  <div class="widget-box">
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px">
      <h4 style="margin:0">Interactive Metric Explorer (Acc@K across K = 1..20)</h4>
      <label style="font-size:14px;font-weight:700">
        Cutoff K = <strong>{{ kVal }}</strong>
        <input type="range" min="1" max="20" v-model.number="kVal" style="vertical-align:middle;margin-left:8px" />
      </label>
    </div>

    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">
      <button v-for="m in allModels" :key="m.model" class="nav-btn"
              :class="{ primary: enabled.includes(m.model) }"
              @click="toggleModel(m.model)">
        {{ m.model }}: {{ (accAt(m, kVal) * 100).toFixed(2) }}%
      </button>
    </div>

    <div style="display:flex;flex-direction:column;gap:8px">
      <div v-for="m in activeModels" :key="m.model" style="display:flex;align-items:center;gap:10px">
        <span style="width:140px;font-size:13px;font-weight:700">{{ m.model }}</span>
        <div style="flex:1;background:var(--bg);border:1px solid var(--border);border-radius:6px;overflow:hidden">
          <div :style="{ width: (accAt(m, kVal) * 100) + '%', background: m.model.includes('Ens(+') ? '#42b883' : '#35495e', color: m.model.includes('Ens(+') ? '#0f172a' : '#fff', padding: '4px 10px', fontSize: '12.5px', fontWeight: '700' }">
            {{ (accAt(m, kVal) * 100).toFixed(2) }}% @ K={{ kVal }}
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue';
import a04 from '../data/a04_acck_curves.json';

const kVal = ref(5);
const allModels = a04.models;
const enabled = ref(allModels.map(m => m.model));

const toggleModel = (name) => {
  if (enabled.value.includes(name)) {
    if (enabled.value.length > 1) enabled.value = enabled.value.filter(x => x !== name);
  } else {
    enabled.value = [...enabled.value, name];
  }
};

const activeModels = computed(() => allModels.filter(m => enabled.value.includes(m.model)));
const accAt = (m, k) => {
  const pt = m.curve_k1_to_20.find(p => p.k === k);
  return pt ? pt.acc : 0;
};
</script>
