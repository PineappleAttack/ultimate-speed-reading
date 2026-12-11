<script setup>
import { computed } from 'vue';
import { Radar } from 'vue-chartjs';
import { Chart as ChartJS, RadialLinearScale, PointElement, LineElement, Filler, Tooltip } from 'chart.js';
import { useI18n } from 'vue-i18n';

ChartJS.register(RadialLinearScale, PointElement, LineElement, Filler, Tooltip);

const props = defineProps({ values: { type: Object, required: true } }); // { reading, eye, memory }
const { t } = useI18n();
const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim() || '#c2255c';
const cats = ['reading', 'eye', 'memory'];

const data = computed(() => ({
  labels: cats.map((c) => t(`category.${c}`)),
  datasets: [{
    data: cats.map((c) => props.values[c] ?? 0),
    borderColor: css('--c-accent'), backgroundColor: 'rgba(194, 37, 92, 0.18)', pointBackgroundColor: css('--c-accent'),
  }],
}));
const options = {
  responsive: true, maintainAspectRatio: false, animation: false,
  plugins: { legend: { display: false } },
  scales: { r: { min: 0, max: 100, ticks: { stepSize: 25, backdropColor: 'transparent' }, grid: { color: 'rgba(128,128,128,0.25)' } } },
};
const summary = computed(() => cats.map((c) => `${t(`category.${c}`)}: ${props.values[c] ?? '–'}`).join(', '));
</script>

<template>
  <div class="radar" role="img" :aria-label="summary">
    <Radar :data="data" :options="options" />
  </div>
</template>

<style scoped>
.radar { height: 260px; }
</style>
