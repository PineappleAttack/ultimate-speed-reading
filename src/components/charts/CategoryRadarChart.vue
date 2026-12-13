<script setup>
import { computed } from 'vue';
import { Radar } from 'vue-chartjs';
import { Chart as ChartJS, RadialLinearScale, PointElement, LineElement, Filler, Tooltip } from 'chart.js';
import { useI18n } from 'vue-i18n';

import { useThemeColors } from '@/core/useThemeColors.js';

ChartJS.register(RadialLinearScale, PointElement, LineElement, Filler, Tooltip);

const props = defineProps({ values: { type: Object, required: true } }); // { reading, eye, memory }
const { t } = useI18n();
const colors = useThemeColors();
const cats = ['reading', 'eye', 'memory'];

const data = computed(() => ({
  labels: cats.map((c) => t(`category.${c}`)),
  datasets: [{
    data: cats.map((c) => props.values[c] ?? 0),
    borderColor: colors.value.accent, backgroundColor: `${colors.value.accent}2e`, pointBackgroundColor: colors.value.accent,
  }],
}));
const options = computed(() => ({
  responsive: true, maintainAspectRatio: false, animation: false,
  plugins: { legend: { display: false } },
  scales: { r: { min: 0, max: 100, ticks: { stepSize: 25, backdropColor: 'transparent', color: colors.value.inkSoft }, grid: { color: `${colors.value.line}55` }, angleLines: { color: `${colors.value.line}55` }, pointLabels: { color: colors.value.ink } } },
}));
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
