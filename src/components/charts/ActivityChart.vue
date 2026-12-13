<script setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

const props = defineProps({
  days: { type: Array, required: true }, // [{ key, date, minutes, runs }] oldest first
  label: { type: String, required: true },
});
const { t, locale } = useI18n();

const CELL = 14;
const GAP = 3;
const LEFT = 0;
const TOP = 4;
// Monday-first column layout: pad the first week so rows are weekdays.
const lead = computed(() => (props.days.length ? (props.days[0].date.getDay() + 6) % 7 : 0));
const cells = computed(() => props.days.map((d, i) => {
  const idx = i + lead.value;
  const level = d.runs === 0 ? 0 : d.minutes < 5 ? 1 : d.minutes < 15 ? 2 : 3;
  const text = d.runs === 0
    ? t('stats.dayNone', { date: d.date.toLocaleDateString(locale.value) })
    : t('stats.dayActive', { date: d.date.toLocaleDateString(locale.value), min: Math.round(d.minutes), runs: d.runs }, d.runs);
  return { ...d, level, text, cx: LEFT + Math.floor(idx / 7) * (CELL + GAP), cy: TOP + (idx % 7) * (CELL + GAP) };
}));
const width = computed(() => LEFT + Math.ceil((props.days.length + lead.value) / 7) * (CELL + GAP));
const height = TOP + 7 * (CELL + GAP);
const activeDays = computed(() => props.days.filter((d) => d.runs > 0).length);
</script>

<template>
  <figure class="act">
    <svg :viewBox="`0 0 ${width} ${height}`" role="img" :aria-label="`${label}. ${$t('stats.activitySummary', { active: activeDays, total: days.length })}`" focusable="false">
      <rect v-for="c in cells" :key="c.key" :class="['cell', `l${c.level}`]" :x="c.cx" :y="c.cy" :width="CELL" :height="CELL" rx="3">
        <title>{{ c.text }}</title>
      </rect>
    </svg>
    <figcaption class="legend muted">
      <span>{{ $t('stats.less') }}</span>
      <svg viewBox="0 0 70 14" aria-hidden="true" focusable="false">
        <rect v-for="l in 4" :key="l" :class="['cell', `l${l - 1}`]" :x="(l - 1) * 17" y="0" width="14" height="14" rx="3" />
      </svg>
      <span>{{ $t('stats.more') }}</span>
    </figcaption>
  </figure>
</template>

<style scoped lang="scss">
.act { margin: 0; display: grid; gap: var(--space-2); }
svg { width: 100%; height: auto; max-height: 160px; }
.cell { stroke: var(--c-line); stroke-width: 1; }
.l0 { fill: var(--c-surface); }
.l1 { fill: color-mix(in srgb, var(--c-brand) 35%, var(--c-surface)); }
.l2 { fill: color-mix(in srgb, var(--c-brand) 65%, var(--c-surface)); }
.l3 { fill: var(--c-brand); }
.legend { display: flex; align-items: center; gap: var(--space-2); font-size: var(--fs-sm); svg { width: 70px; height: 14px; } }
</style>
