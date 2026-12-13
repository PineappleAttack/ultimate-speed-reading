<script setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

const props = defineProps({
  points: { type: Array, required: true }, // [{ t, v }] with v in 0..100
  label: { type: String, required: true },
  threshold: { type: Number, default: 70 },
});
const { t, locale } = useI18n();

const W = 320;
const H = 160;
const PAD = { l: 34, r: 10, t: 10, b: 24 };
const x = (i) => (props.points.length < 2 ? (PAD.l + W - PAD.r) / 2 : PAD.l + (i * (W - PAD.l - PAD.r)) / (props.points.length - 1));
const y = (v) => PAD.t + ((100 - v) * (H - PAD.t - PAD.b)) / 100;
const fmt = (ts) => new Date(ts).toLocaleDateString(locale.value, { day: '2-digit', month: '2-digit' });

const path = computed(() => props.points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.v).toFixed(1)}`).join(' '));
const ticks = [0, 50, 100];
const summary = computed(() => {
  const vs = props.points.map((p) => p.v);
  return t('stats.comprehensionSummary', { n: vs.length, first: vs[0], last: vs.at(-1), min: Math.min(...vs), max: Math.max(...vs) });
});
</script>

<template>
  <figure class="cmp">
    <svg :viewBox="`0 0 ${W} ${H}`" role="img" :aria-label="`${label}. ${summary}`" focusable="false">
      <g class="grid">
        <template v-for="v in ticks" :key="v">
          <line :x1="PAD.l" :x2="W - PAD.r" :y1="y(v)" :y2="y(v)" />
          <text :x="PAD.l - 6" :y="y(v) + 4" text-anchor="end">{{ v }}%</text>
        </template>
      </g>
      <line class="thr" :x1="PAD.l" :x2="W - PAD.r" :y1="y(threshold)" :y2="y(threshold)" />
      <path class="ln" :d="path" />
      <circle v-for="(p, i) in points" :key="p.t + '-' + i" class="dot" :cx="x(i)" :cy="y(p.v)" r="3.5" />
      <text class="xl" :x="PAD.l" :y="H - 6">{{ fmt(points[0].t) }}</text>
      <text v-if="points.length > 1" class="xl" :x="W - PAD.r" :y="H - 6" text-anchor="end">{{ fmt(points.at(-1).t) }}</text>
    </svg>
    <figcaption class="muted">{{ $t('stats.comprehensionLegend', { n: threshold }) }}</figcaption>
    <details>
      <summary>{{ $t('stats.showTable') }}</summary>
      <table class="tbl">
        <thead><tr><th scope="col">{{ $t('stats.date') }}</th><th scope="col">{{ $t('stats.comprehension') }}</th></tr></thead>
        <tbody>
          <tr v-for="(p, i) in points.slice(-20)" :key="p.t + '-' + i"><th scope="row">{{ fmt(p.t) }}</th><td class="num">{{ p.v }}%</td></tr>
        </tbody>
      </table>
    </details>
  </figure>
</template>

<style scoped lang="scss">
.cmp { margin: 0; display: grid; gap: var(--space-2); }
svg { width: 100%; height: auto; max-height: 220px; }
.grid line { stroke: var(--c-line); stroke-width: 1; }
text { fill: var(--c-ink-soft); font: 10px var(--font-ui); }
.thr { stroke: var(--c-good); stroke-width: 1.5; stroke-dasharray: 4 3; }
.ln { fill: none; stroke: var(--c-accent); stroke-width: 2; stroke-linejoin: round; }
.dot { fill: var(--c-accent); stroke: var(--c-surface); stroke-width: 1.5; }
.tbl { width: 100%; border-collapse: collapse; th, td { text-align: left; padding: var(--space-1) var(--space-2); border-bottom: 1px solid var(--c-line); } th[scope='row'] { font-weight: 400; } }
summary { cursor: pointer; min-height: 44px; display: flex; align-items: center; }
</style>
