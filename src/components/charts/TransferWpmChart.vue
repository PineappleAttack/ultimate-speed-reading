<script setup>
import { computed } from 'vue';
import { Line } from 'vue-chartjs';
import { Chart as ChartJS, LineElement, PointElement, LinearScale, CategoryScale, Tooltip, Filler } from 'chart.js';

import { useThemeColors, chartScale } from '@/core/useThemeColors.js';
ChartJS.register(LineElement, PointElement, LinearScale, CategoryScale, Tooltip, Filler);

const props = defineProps({
  runs: { type: Array, required: true }, // results of reading-normal, valid only
  label: { type: String, default: '' },
});

const colors = useThemeColors();

const data = computed(() => ({
  labels: props.runs.map((r) => new Date(r.timestamp).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })),
  datasets: [{
    label: props.label,
    data: props.runs.map((r) => r.raw.transferWpm),
    borderColor: colors.value.accent,
    backgroundColor: 'transparent',
    pointBackgroundColor: colors.value.accent,
    tension: 0.25,
  }],
}));

const options = computed(() => ({
  responsive: true,
  maintainAspectRatio: false,
  animation: false,
  plugins: { legend: { display: false } },
  scales: { y: { beginAtZero: true, ...chartScale(colors.value) }, x: { ...chartScale(colors.value, { grid: false }) } },
}));
</script>

<template>
  <div class="chart" role="img" :aria-label="label">
    <Line :data="data" :options="options" />
  </div>
</template>

<style scoped>
.chart { height: 220px; }
</style>
