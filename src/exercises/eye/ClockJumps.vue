<script setup>
import { ref, onMounted, onBeforeUnmount, watch } from 'vue';
import { buildClockRounds, ringPosition, clockScore, meanScore, CLOCK_SLOTS } from '@/engines/ScanEngine.js';
import { createScheduler, playTimeline } from '@/core/useScheduler.js';
import { bindSpeed } from '@/core/eyeSpeed.js';
import { useReducedMotion } from '@/core/useReducedMotion.js';

const props = defineProps({
  params: { type: Object, required: true }, // { rounds, jumps, jumpMs }
  seed: { type: Number, default: 0 },
  paused: Boolean,
  speed: { type: Number, default: 1 }, // pace factor, see core/eyeSpeed.js
});
const emit = defineEmits(['finished', 'progress', 'abort']);

const reduced = useReducedMotion();
const rounds = buildClockRounds(props.seed, props.params);
const sched = createScheduler();
bindSpeed(props, sched);
const round = ref(0);
const step = ref(0);
const phase = ref('watch'); // watch | choose
const scores = [];
const slots = Array.from({ length: CLOCK_SLOTS }, (_, k) => k);

const place = (k) => {
  const p = ringPosition(k, 42, CLOCK_SLOTS);
  return { left: `${50 + p.x}%`, top: `${50 + p.y}%` };
};
const hourLabel = (k) => (k === 0 ? 12 : k);

function startRound() {
  phase.value = 'watch';
  step.value = 0;
  const each = Math.max(700, props.params.jumpMs) * (reduced.value ? 1.4 : 1);
  playTimeline(
    sched,
    rounds[round.value].path.map((_, i) => (i === 0 ? each * 1.3 : each)),
    (i) => { step.value = i; },
    () => { phase.value = 'choose'; },
  );
}

function pick(k) {
  if (phase.value !== 'choose' || props.paused) return;
  scores.push(clockScore(rounds[round.value].end, k));
  emit('progress', scores.length / rounds.length);
  if (scores.length >= rounds.length) {
    emit('finished', { accuracy: meanScore(scores), rounds: rounds.length, jumps: props.params.jumps, jumpMs: props.params.jumpMs });
    return;
  }
  round.value += 1;
  startRound();
}

onMounted(startRound);
onBeforeUnmount(() => sched.clear());
watch(() => props.paused, (p) => (p ? sched.pause() : sched.resume()));
</script>

<template>
  <div class="cj">
    <p class="muted num">{{ $t('clock.round', { n: round + 1, total: rounds.length }) }}</p>
    <div class="cj__face" role="group" :aria-label="$t('clock.stage')">
      <button
        v-for="k in slots" :key="k" class="cj__slot"
        :class="{ 'cj__slot--on': phase === 'watch' && rounds[round].path[step] === k }" :style="place(k)"
        :disabled="phase !== 'choose'" :aria-label="$t('clock.place', { n: hourLabel(k) })" @click="pick(k)"
      >
        <span aria-hidden="true">{{ hourLabel(k) }}</span>
      </button>
    </div>
    <p class="muted" role="status">{{ phase === 'watch' ? $t('clock.instruction') : $t('clock.choose') }}</p>
  </div>
</template>

<style scoped lang="scss">
.cj { display: grid; gap: var(--space-3); justify-items: center; }
.cj__face { position: relative; width: min(100%, 28rem, 60vh); aspect-ratio: 1; border-radius: 50%;
  background: radial-gradient(circle, var(--c-surface) 0 55%, color-mix(in srgb, var(--c-surface) 40%, var(--c-paper)) 100%);
  box-shadow: inset 0 0 0 2px var(--c-line), var(--c-shadow);
  &::after { content: ''; position: absolute; left: 50%; top: 50%; width: 10px; height: 10px; border-radius: 50%; background: var(--c-control); transform: translate(-50%, -50%); }
}
.cj__slot { position: absolute; width: 14%; aspect-ratio: 1; min-width: 40px; transform: translate(-50%, -50%); border-radius: 50%; border: 2px solid var(--c-control); background: var(--c-surface); color: var(--c-ink); font: 700 1rem var(--font-ui); cursor: default; }
.cj__slot:not(:disabled) { cursor: pointer; border-color: var(--c-ink); }
.cj__slot--on { background: var(--c-accent); border-color: var(--c-accent); color: var(--c-accent-ink); box-shadow: 0 0 0 6px color-mix(in srgb, var(--c-accent) 22%, transparent); }
</style>
