<script setup>
import { ref, onMounted, onBeforeUnmount, watch } from 'vue';
import BaseButton from '@/components/common/BaseButton.vue';
import { buildDoubleTrials, ringPosition, scoreDouble, meanScore, RING_POSITIONS } from '@/engines/ScanEngine.js';
import { createScheduler } from '@/core/useScheduler.js';
import { bindSpeed } from '@/core/eyeSpeed.js';

const props = defineProps({
  params: { type: Object, required: true }, // { trials, radius, showMs }
  seed: { type: Number, default: 0 },
  paused: Boolean,
  speed: { type: Number, default: 1 }, // pace factor, see core/eyeSpeed.js
});
const emit = defineEmits(['finished', 'progress', 'abort']);

const trials = buildDoubleTrials(props.seed, props.params);
const sched = createScheduler();
bindSpeed(props, sched);
const i = ref(0);
const phase = ref('wait'); // wait | show | choose
const shape = ref(null);
const slot = ref(null);
const scores = [];
const slots = Array.from({ length: RING_POSITIONS }, (_, k) => k);
const names = ['top', 'topRight', 'right', 'bottomRight', 'bottom', 'bottomLeft', 'left', 'topLeft'];

function startTrial() {
  phase.value = 'wait';
  shape.value = null;
  slot.value = null;
  // One display per trial, at least 1.2 s of rest first: no flashing.
  sched.after(1200, () => {
    phase.value = 'show';
    sched.after(Math.max(400, props.params.showMs), () => { phase.value = 'choose'; });
  });
}

function confirm() {
  scores.push(scoreDouble(trials[i.value], shape.value, slot.value));
  emit('progress', scores.length / trials.length);
  if (scores.length >= trials.length) {
    emit('finished', { accuracy: meanScore(scores), trials: trials.length, showMs: props.params.showMs });
    return;
  }
  i.value += 1;
  startTrial();
}

const pos = (k) => {
  const p = ringPosition(k, props.params.radius * 44);
  return { left: `${50 + p.x}%`, top: `${50 + p.y}%` };
};

onMounted(startTrial);
onBeforeUnmount(() => sched.clear());
watch(() => props.paused, (p) => (p ? sched.pause() : sched.resume()));
</script>

<template>
  <div class="dt">
    <div class="dt__stage eye-stage" role="group" :aria-label="$t('double.stage')">
      <span v-if="phase === 'show'" class="dt__centre" :class="`dt__centre--${trials[i].shape}`" aria-hidden="true" />
      <span v-else class="dt__cross eye-cross" aria-hidden="true" />
      <template v-if="phase === 'show'">
        <span v-for="k in slots" :key="`d${k}`" class="dt__spoke" :style="pos(k)" aria-hidden="true">{{ k === trials[i].slot ? '★' : '·' }}</span>
      </template>
      <template v-if="phase === 'choose'">
        <button
          v-for="k in slots" :key="k" class="dt__slot" :class="{ 'dt__slot--on': slot === k }" :style="pos(k)"
          :aria-pressed="slot === k" :aria-label="$t(`ring.pos.${names[k]}`)" @click="slot = k"
        />
      </template>
    </div>
    <div v-if="phase === 'choose'" class="dt__bar">
      <div class="row" role="group" :aria-label="$t('double.shapeQ')">
        <BaseButton :variant="shape === 'circle' ? 'primary' : 'ghost'" :aria-pressed="shape === 'circle'" @click="shape = 'circle'">{{ $t('double.circle') }}</BaseButton>
        <BaseButton :variant="shape === 'square' ? 'primary' : 'ghost'" :aria-pressed="shape === 'square'" @click="shape = 'square'">{{ $t('double.square') }}</BaseButton>
      </div>
      <p class="dt__status" role="status">{{ $t('double.choose') }}</p>
      <BaseButton :disabled="!shape || slot === null" @click="confirm">{{ $t('double.confirm') }}</BaseButton>
    </div>
    <p v-else class="muted">{{ $t('double.instruction') }}</p>
    <p class="muted num">{{ $t('flash.trial', { n: i + 1, total: trials.length }) }}</p>
  </div>
</template>

<style scoped lang="scss">
.dt { display: grid; gap: var(--space-3); justify-items: center; }
.dt__stage { position: relative; width: min(100%, 28rem, 56vh); aspect-ratio: 1; border-radius: var(--radius-lg); }
.dt__cross, .dt__centre { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); }
.dt__centre { width: 2.6rem; height: 2.6rem; background: var(--c-ink); }
.dt__centre--circle { border-radius: 50%; }
.dt__spoke { position: absolute; transform: translate(-50%, -50%); font: 700 1.8rem / 1 var(--font-ui); color: var(--c-ink-soft); }
.dt__slot { position: absolute; width: 11%; aspect-ratio: 1; min-width: 36px; transform: translate(-50%, -50%); border-radius: 50%; border: 2px solid var(--c-ink); background: var(--c-surface); cursor: pointer; }
.dt__slot--on { background: var(--c-ink); box-shadow: 0 0 0 6px color-mix(in srgb, var(--c-ink) 22%, transparent); }
.dt__bar { display: grid; gap: var(--space-2); justify-items: center; }
.dt__status { margin: 0; font-weight: 700; }
</style>
