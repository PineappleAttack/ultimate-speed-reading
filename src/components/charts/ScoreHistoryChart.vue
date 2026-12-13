<script setup>
import { computed } from 'vue';
import { Line } from 'vue-chartjs';
import { Chart as ChartJS, LineElement, PointElement, LinearScale, CategoryScale, Tooltip } from 'chart.js';

import { useThemeColors, chartScale } from '@/core/useThemeColors.js';
ChartJS.register(LineElement, PointElement, LinearScale, CategoryScale, Tooltip);

const props = defineProps({
  points: { type: Array, required: true }, // [{ t, v }]
  label: { type: String, default: '' },
  max: { type: Number, default: undefined },
});

const colors = useThemeColors();
const data = computed(() => ({
  labels: props.points.map((p) => new Date(p.t).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })),
  datasets: [{
    label: props.label, data: props.points.map((p) => p.v),
    borderColor: colors.value.accent, pointBackgroundColor: colors.value.accent, backgroundColor: 'transparent', tension: 0.25,
  }],
}));
const options = computed(() => ({
  responsive: true, maintainAspectRatio: false, animation: false,
  plugins: { legend: { display: false } },
  scales: { y: { beginAtZero: true, max: props.max, ...chartScale(colors.value) }, x: { ...chartScale(colors.value, { grid: false }) } },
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
