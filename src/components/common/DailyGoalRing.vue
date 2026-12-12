<script setup>
import { computed } from 'vue';
import { clamp } from '@/core/scoring.js';

const props = defineProps({
  fraction: { type: Number, default: 0 },
  minutes: { type: Number, default: 0 },
  goal: { type: Number, default: 15 },
  label: { type: String, default: '' },
});
const R = 52;
const C = 2 * Math.PI * R;
const dash = computed(() => `${C * clamp(0, 1, props.fraction)} ${C}`);
</script>

<template>
  <div class="ring" role="progressbar" :aria-label="label" aria-valuemin="0" :aria-valuemax="goal" :aria-valuenow="Math.round(minutes)">
    <svg viewBox="0 0 120 120" aria-hidden="true">
      <circle cx="60" cy="60" :r="R" class="ring__bg" />
      <circle cx="60" cy="60" :r="R" class="ring__fg" :stroke-dasharray="dash" transform="rotate(-90 60 60)" />
    </svg>
    <p class="ring__txt num"><strong>{{ Math.round(minutes) }}</strong><span>/ {{ goal }} min</span></p>
  </div>
</template>

<style scoped lang="scss">
.ring { position: relative; width: 9rem; height: 9rem; }
svg { width: 100%; height: 100%; }
.ring__bg { fill: none; stroke: var(--c-line); stroke-width: 10; }
.ring__fg { fill: none; stroke: var(--c-good); stroke-width: 10; stroke-linecap: round; transition: stroke-dasharray 0.4s; }
.ring__txt { position: absolute; inset: 0; margin: 0; max-width: none; display: grid; place-content: center; text-align: center; strong { font: 700 2rem / 1 var(--font-ui); } span { color: var(--c-ink-soft); font-size: var(--fs-xs); } }
@media (prefers-reduced-motion: reduce) { .ring__fg { transition: none; } }
</style>
