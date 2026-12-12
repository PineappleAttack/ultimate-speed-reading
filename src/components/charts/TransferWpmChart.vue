<script setup>
import { computed } from 'vue';
import { Line } from 'vue-chartjs';
import { Chart as ChartJS, LineElement, PointElement, LinearScale, CategoryScale, Tooltip, Filler } from 'chart.js';

ChartJS.register(LineElement, PointElement, LinearScale, CategoryScale, Tooltip, Filler);

const props = defineProps({
  runs: { type: Array, required: true }, // results of reading-normal, valid only
  label: { type: String, default: '' },
});

const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim() || '#c2255c';

const data = computed(() => ({
  labels: props.runs.map((r) => new Date(r.timestamp).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })),
  datasets: [{
    label: props.label,
    data: props.runs.map((r) => r.raw.transferWpm),
    borderColor: css('--c-accent'),
    backgroundColor: 'transparent',
    pointBackgroundColor: css('--c-accent'),
    tension: 0.25,
  }],
}));

const options = {
  responsive: true,
  maintainAspectRatio: false,
  animation: false,
  plugins: { legend: { display: false } },
  scales: { y: { beginAtZero: true, grid: { color: 'rgba(128,128,128,0.2)' } }, x: { grid: { display: false } } },
};
</script>

<template>
  <div class="chart" role="img" :aria-label="label">
    <Line :data="data" :options="options" />
  </div>
</template>

<style scoped>
.chart { height: 220px; }
</style>
