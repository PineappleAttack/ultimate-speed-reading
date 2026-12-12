<script setup>
import { ref, onMounted, onBeforeUnmount, watch } from 'vue';
import BaseButton from '@/components/common/BaseButton.vue';
import { buildNBack, scoreNBack } from '@/engines/StreamEngine.js';
import { createScheduler, playTimeline } from '@/core/useScheduler.js';
import { useKeyboard } from '@/core/useKeyboard.js';
import { dPrime } from '@/core/stats.js';

const props = defineProps({
  params: { type: Object, required: true }, // { n, trials, stimulusMs, shownMs }
  seed: { type: Number, default: 0 },
  paused: Boolean,
});
const emit = defineEmits(['finished', 'progress', 'abort']);

const seq = buildNBack(props.seed, { n: props.params.n, trials: props.params.trials });
const sched = createScheduler();
const idx = ref(0);
const visible = ref(false);
const responses = new Array(seq.length).fill(false);
const pressed = ref(false);

onMounted(() => {
  const each = props.params.stimulusMs;
  playTimeline(
    sched,
    seq.map(() => each),
    (i) => {
      idx.value = i; visible.value = true; pressed.value = false;
      emit('progress', i / seq.length);
      sched.after(props.params.shownMs, () => { visible.value = false; });
    },
    finish,
  );
});
onBeforeUnmount(() => sched.clear());
watch(() => props.paused, (p) => (p ? sched.pause() : sched.resume()));

function press() {
  if (props.paused || pressed.value) return;
  responses[idx.value] = true;
  pressed.value = true;
}

function finish() {
  const counts = scoreNBack(seq, responses, props.params.n);
  emit('progress', 1);
  // Only summaries are stored, never single trials.
  emit('finished', { ...counts, dPrime: Math.round(dPrime(counts) * 100) / 100, n: props.params.n, trials: seq.length });
}
useKeyboard({ a: press, A: press });
</script>

<template>
  <div class="nb">
    <p class="muted nb__rule">{{ $t('nback.rule', { n: params.n }) }}</p>
    <div class="nb__stage" role="img" :aria-label="$t('nback.stage')">
      <span class="nb__letter" aria-hidden="true">{{ visible ? seq[idx].letter : '' }}</span>
    </div>
    <BaseButton class="nb__btn" @click="press">{{ pressed ? $t('nback.pressed') : $t('nback.same') }}</BaseButton>
    <p class="muted">{{ $t('nback.key') }}</p>
  </div>
</template>

<style scoped lang="scss">
.nb { display: grid; justify-items: center; gap: var(--space-4); }
.nb__stage { display: grid; place-items: center; width: 14rem; height: 14rem; border: 2px dashed var(--c-line); border-radius: var(--radius-lg); }
.nb__letter { font: 700 6rem / 1 var(--font-ui); }
.nb__btn { min-width: 14rem; min-height: 56px; }
</style>
