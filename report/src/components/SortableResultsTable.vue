<template>
  <div class="widget-box">
    <h4 style="margin-top:0">Interactive Model Benchmark Table (Click Column Headers to Sort)</h4>
    <div class="table-scroll">
      <table>
        <thead>
          <tr>
            <th v-for="col in cols" :key="col.key" @click="toggleSort(col.key)" style="cursor:pointer; user-select:none">
              {{ col.label }} <span v-if="sortKey === col.key">{{ sortAsc ? '▲' : '▼' }}</span>
            </th>
            <th>Notebook Acc@5</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in sorted" :key="row.model" :style="row.isFinal ? 'font-weight:700;background:var(--green-soft)' : ''">
            <td>{{ row.model }} <span class="prov-badge prov-measured">✓ measured</span></td>
            <td>{{ (row.acc_1 * 100).toFixed(2) }}%</td>
            <td>{{ (row.acc_5 * 100).toFixed(2) }}%</td>
            <td>{{ (row.acc_10 * 100).toFixed(2) }}%</td>
            <td>{{ (row.acc_20 * 100).toFixed(2) }}%</td>
            <td>{{ row.mrr.toFixed(4) }}</td>
            <td>{{ (row.nb_acc5 * 100).toFixed(2) }}% <span class="prov-badge prov-notebook">ⓘ notebook</span></td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue';
import a04 from '../data/a04_acck_curves.json';

const sortKey = ref('acc_5');
const sortAsc = ref(false);

const cols = [
  { key: 'model', label: 'Model' },
  { key: 'acc_1', label: 'Acc@1' },
  { key: 'acc_5', label: 'Acc@5' },
  { key: 'acc_10', label: 'Acc@10' },
  { key: 'acc_20', label: 'Acc@20' },
  { key: 'mrr', label: 'MRR' },
];

const rows = a04.models.map(m => ({
  model: m.model,
  ...m.measured,
  nb_acc5: m.delivered_notebook.acc_5 || 0,
  isFinal: m.model.includes('Ens(+'),
}));

const toggleSort = (k) => {
  if (sortKey.value === k) sortAsc.value = !sortAsc.value;
  else { sortKey.value = k; sortAsc.value = false; }
};

const sorted = computed(() => [...rows].sort((a, b) => {
  const va = a[sortKey.value], vb = b[sortKey.value];
  const cmp = typeof va === 'string' ? va.localeCompare(vb) : va - vb;
  return sortAsc.value ? cmp : -cmp;
}));
</script>
