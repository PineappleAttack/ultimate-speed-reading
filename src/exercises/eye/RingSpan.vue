<script setup>
import { ref, reactive, onMounted, onBeforeUnmount, watch } from 'vue';
import BaseButton from '@/components/common/BaseButton.vue';
import { buildRingTrials, ringPosition, scoreSetRecall, meanScore, RING_POSITIONS } from '@/engines/ScanEngine.js';
import { createScheduler } from '@/core/useScheduler.js';
import { bindSpeed } from '@/core/eyeSpeed.js';

const props = defineProps({
  params: { type: Object, required: true }, // { trials, dots, radius, showMs }
  seed: { type: Number, default: 0 },
  paused: Boolean,
  speed: { type: Number, default: 1 }, // pace factor, see core/eyeSpeed.js
});
const emit = defineEmits(['finished', 'progress', 'abort']);

const trials = buildRingTrials(props.seed, props.params);
const sched = createScheduler();
bindSpeed(props, sched);
const i = ref(0);
const phase = ref('wait'); // wait | show | choose
const chosen = reactive(new Set());
const scores = [];
const slots = Array.from({ length: RING_POSITIONS }, (_, k) => k);
const names = ['top', 'topRight', 'right', 'bottomRight', 'bottom', 'bottomLeft', 'left', 'topLeft'];

function startTrial() {
  phase.value = 'wait';
  chosen.clear();
  // Fixation pause, one display, then the answer: far fewer than 3 changes per second.
  sched.after(1200, () => {
    phase.value = 'show';
    sched.after(props.params.showMs, () => { phase.value = 'choose'; });
  });
}

function toggle(k) {
  if (phase.value !== 'choose' || props.paused) return;
  if (chosen.has(k)) chosen.delete(k); else chosen.add(k);
}

function confirm() {
  scores.push(scoreSetRecall(trials[i.value], [...chosen]).score);
  emit('progress', scores.length / trials.length);
  if (scores.length >= trials.length) {
    emit('finished', { accuracy: meanScore(scores), trials: trials.length, dots: props.params.dots, showMs: props.params.showMs });
    return;
  }
  i.value += 1;
  startTrial();
}

const pos = (k) => {
  const p = ringPosition(k, props.params.radius * 46);
  return { left: `${50 + p.x}%`, top: `${50 + p.y}%` };
};
const lit = (k) => phase.value === 'show' && trials[i.value].includes(k);

onMounted(startTrial);
onBeforeUnmount(() => sched.clear());
watch(() => props.paused, (p) => (p ? sched.pause() : sched.resume()));
</script>

<template>
  <div class="rs">
    <div class="rs__stage eye-stage" :aria-label="$t('ring.stage')" role="group">
      <span class="rs__cross" aria-hidden="true"><span class="eye-cross" /></span>
      <button
        v-for="k in slots" :key="k" class="rs__slot"
        :class="{ 'rs__slot--lit': lit(k), 'rs__slot--on': chosen.has(k) }" :style="pos(k)"
        :disabled="phase !== 'choose'" :aria-pressed="chosen.has(k)" :aria-label="$t(`ring.pos.${names[k]}`)" @click="toggle(k)"
      />
    </div>
    <div v-if="phase === 'choose'" class="rs__bar">
      <p class="rs__status" role="status">{{ $t('ring.choose', { n: params.dots }) }}</p>
      <BaseButton @click="confirm">{{ $t('ring.confirm') }}</BaseButton>
    </div>
    <p v-else class="muted">{{ $t('ring.instruction') }}</p>
    <p class="muted num">{{ $t('flash.trial', { n: i + 1, total: trials.length }) }}</p>
  </div>
</template>

<style scoped lang="scss">
.rs { display: grid; gap: var(--space-3); justify-items: center; }
.rs__stage { position: relative; width: min(100%, 30rem, 62vh); aspect-ratio: 1; border-radius: var(--radius-lg); }
.rs__cross { position: absolute; inset: 0; display: grid; place-items: center; pointer-events: none; }
.rs__slot { position: absolute; width: 11%; aspect-ratio: 1; min-width: 36px; transform: translate(-50%, -50%); border-radius: 50%; border: 2px solid var(--c-control); background: var(--c-surface); cursor: default; }
.rs__slot:not(:disabled) { cursor: pointer; border-color: var(--c-ink); }
.rs__slot--lit { background: var(--c-accent); border-color: var(--c-accent); box-shadow: 0 0 0 6px color-mix(in srgb, var(--c-accent) 22%, transparent); }
.rs__slot--on { background: var(--c-ink); }
.rs__bar { display: grid; gap: var(--space-2); justify-items: center; }
.rs__status { margin: 0; font-weight: 700; }
</style>
