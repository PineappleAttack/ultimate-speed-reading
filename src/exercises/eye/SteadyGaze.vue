<script setup>
import { ref, onMounted, onBeforeUnmount, watch } from 'vue';
import BaseButton from '@/components/common/BaseButton.vue';
import { buildFixationStream } from '@/engines/ScanEngine.js';
import { countAccuracy } from '@/engines/MovingTargetEngine.js';
import { createScheduler, playTimeline } from '@/core/useScheduler.js';
import { bindSpeed } from '@/core/eyeSpeed.js';
import { useReducedMotion } from '@/core/useReducedMotion.js';

const props = defineProps({
  params: { type: Object, required: true }, // { items, intervalMs }
  seed: { type: Number, default: 0 },
  paused: Boolean,
  speed: { type: Number, default: 1 }, // pace factor, see core/eyeSpeed.js
});
const emit = defineEmits(['finished', 'progress', 'abort']);

const DRIFTERS = [
  { top: '12%', left: '8%' }, { top: '70%', left: '12%' }, { top: '38%', left: '90%' },
  { top: '82%', left: '84%' }, { top: '10%', left: '76%' }, { top: '52%', left: '4%' },
];
const reduced = useReducedMotion();
const stream = buildFixationStream(props.seed, { items: props.params.items });
const sched = createScheduler();
bindSpeed(props, sched);
const phase = ref('watch');
const idx = ref(0);
const answer = ref('');

onMounted(() => {
  // One change per interval, never faster than 1 per 900 ms (far below 3 per second).
  const each = Math.max(900, props.params.intervalMs) * (reduced.value ? 1.4 : 1);
  playTimeline(
    sched,
    stream.digits.map(() => each),
    (i) => { idx.value = i; emit('progress', (i / stream.digits.length) * 0.9); },
    () => { phase.value = 'answer'; emit('progress', 0.9); },
  );
});
onBeforeUnmount(() => sched.clear());
watch(() => props.paused, (p) => (p ? sched.pause() : sched.resume()));

function submit() {
  const entered = Number.parseInt(answer.value, 10);
  emit('progress', 1);
  emit('finished', {
    target: stream.target, count: stream.count, entered: Number.isFinite(entered) ? entered : null,
    accuracy: countAccuracy(stream.count, entered), items: stream.digits.length, intervalMs: props.params.intervalMs,
  });
}
</script>

<template>
  <div class="sg">
    <template v-if="phase === 'watch'">
      <p class="sg__target" aria-hidden="true">{{ $t('gaze.target') }} <strong>{{ stream.target }}</strong></p>
      <div class="sg__stage" role="img" :aria-label="$t('gaze.stage', { digit: stream.target })">
        <span v-for="(d, n) in DRIFTERS" :key="n" class="sg__drift" aria-hidden="true" :style="{ top: d.top, left: d.left, animationDelay: `${-n * 1.3}s` }" />
        <span class="sg__digit" aria-hidden="true">{{ stream.digits[idx] }}</span>
      </div>
      <p class="muted">{{ $t('gaze.instruction', { digit: stream.target }) }}</p>
    </template>
    <form v-else class="sg__ask stack" @submit.prevent="submit">
      <h2>{{ $t('gaze.ask', { digit: stream.target }) }}</h2>
      <label class="sg__label">{{ $t('gaze.label') }}
        <input v-model="answer" type="number" min="0" inputmode="numeric" required autofocus>
      </label>
      <BaseButton type="submit">{{ $t('gaze.submit') }}</BaseButton>
    </form>
  </div>
</template>

<style scoped lang="scss">
.sg { display: grid; gap: var(--space-3); justify-items: center; }
.sg__target { margin: 0; font-size: 1.2rem; strong { font: 700 1.8rem var(--font-ui); } }
.sg__stage { position: relative; width: 100%; height: 50vh; min-height: 18rem; display: grid; place-items: center; border: 1px dashed var(--c-line); border-radius: var(--radius-lg); overflow: hidden; }
.sg__digit { font: 700 5rem / 1 var(--font-ui); }
// Calm distractors drift slowly at the edge. They never blink and stop with reduced motion.
.sg__drift { position: absolute; width: 1.4rem; height: 1.4rem; border-radius: 50%; background: var(--c-line); animation: sg-drift 9s ease-in-out infinite alternate; }
@keyframes sg-drift { from { transform: translate3d(0, -1.5rem, 0); } to { transform: translate3d(0, 1.5rem, 0); } }
:global([data-motion='reduce']) .sg__drift { animation: none; }
@media (prefers-reduced-motion: reduce) { .sg__drift { animation: none; } }
.sg__ask { max-width: 24rem; margin-top: var(--space-8); }
.sg__label { display: grid; gap: var(--space-2); font-weight: 700; input { font: inherit; min-height: 48px; padding: 0 var(--space-3); border: 2px solid var(--c-control); border-radius: var(--radius-sm); background: var(--c-surface); color: var(--c-ink); } }
</style>
