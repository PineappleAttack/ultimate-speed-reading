<script setup>
import { computed } from 'vue';
import { Line } from 'vue-chartjs';
import { Chart as ChartJS, LineElement, PointElement, LinearScale, CategoryScale, Tooltip } from 'chart.js';

ChartJS.register(LineElement, PointElement, LinearScale, CategoryScale, Tooltip);

const props = defineProps({
  points: { type: Array, required: true }, // [{ t, v }]
  label: { type: String, default: '' },
  max: { type: Number, default: undefined },
});

const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim() || '#c2255c';
const data = computed(() => ({
  labels: props.points.map((p) => new Date(p.t).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })),
  datasets: [{
    label: props.label, data: props.points.map((p) => p.v),
    borderColor: css('--c-accent'), pointBackgroundColor: css('--c-accent'), backgroundColor: 'transparent', tension: 0.25,
  }],
}));
const options = computed(() => ({
  responsive: true, maintainAspectRatio: false, animation: false,
  plugins: { legend: { display: false } },
  scales: { y: { beginAtZero: true, max: props.max, grid: { color: 'rgba(128,128,128,0.2)' } }, x: { grid: { display: false } } },
}));
</script>

<template>
  <div class="chart" role="img" :aria-label="label">
    <Line :data="data" :options="options" />
  </div>
</template>

<style scoped>
.chart { height: 200px; }
</style>
