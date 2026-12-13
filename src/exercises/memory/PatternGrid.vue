<script setup>
import { ref, reactive, onMounted, onBeforeUnmount, watch } from 'vue';
import BaseButton from '@/components/common/BaseButton.vue';
import { buildPatterns, scorePattern, meanScore } from '@/engines/WorkingMemoryEngine.js';
import { createScheduler } from '@/core/useScheduler.js';

const props = defineProps({
  params: { type: Object, required: true }, // { rounds, size, cells, showMs }
  seed: { type: Number, default: 0 },
  paused: Boolean,
});
const emit = defineEmits(['finished', 'progress', 'abort']);

const patterns = buildPatterns(props.seed, props.params);
const sched = createScheduler();
const round = ref(0);
const phase = ref('wait'); // wait | show | choose
const chosen = reactive(new Set());
const scores = [];
const cells = Array.from({ length: props.params.size ** 2 }, (_, k) => k);

function startRound() {
  phase.value = 'wait';
  chosen.clear();
  sched.after(900, () => {
    phase.value = 'show';
    sched.after(props.params.showMs, () => { phase.value = 'choose'; });
  });
}

function toggle(k) {
  if (phase.value !== 'choose' || props.paused) return;
  if (chosen.has(k)) chosen.delete(k); else chosen.add(k);
}

function confirm() {
  scores.push(scorePattern(patterns[round.value], [...chosen]).score);
  emit('progress', scores.length / patterns.length);
  if (scores.length >= patterns.length) {
    emit('finished', {
      accuracy: meanScore(scores), rounds: patterns.length, size: props.params.size, cells: props.params.cells,
      showMs: props.params.showMs,
    });
    return;
  }
  round.value += 1;
  startRound();
}

const lit = (k) => phase.value === 'show' && patterns[round.value].includes(k);
const rowOf = (k) => Math.floor(k / props.params.size) + 1;
const colOf = (k) => (k % props.params.size) + 1;

onMounted(startRound);
onBeforeUnmount(() => sched.clear());
watch(() => props.paused, (p) => (p ? sched.pause() : sched.resume()));
</script>

<template>
  <div class="pg">
    <p class="muted num">{{ $t('pattern.round', { n: round + 1, total: patterns.length }) }}</p>
    <div class="pg__grid" role="group" :aria-label="$t('pattern.stage')" :style="{ '--n': params.size }">
      <button
        v-for="k in cells" :key="k" class="pg__cell" :class="{ 'pg__cell--lit': lit(k), 'pg__cell--on': chosen.has(k) }"
        :disabled="phase !== 'choose'" :aria-pressed="chosen.has(k)" :aria-label="$t('pattern.cell', { row: rowOf(k), col: colOf(k) })" @click="toggle(k)"
      />
    </div>
    <div v-if="phase === 'choose'" class="pg__bar">
      <p class="pg__status" role="status">{{ $t('pattern.choose', { n: params.cells }) }}</p>
      <BaseButton @click="confirm">{{ $t('pattern.confirm') }}</BaseButton>
    </div>
    <p v-else class="muted" role="status">{{ phase === 'show' ? $t('pattern.watch') : $t('pattern.ready') }}</p>
  </div>
</template>

<style scoped lang="scss">
.pg { display: grid; gap: var(--space-3); justify-items: center; }
.pg__grid { display: grid; grid-template-columns: repeat(var(--n), 1fr); gap: var(--space-2); width: min(100%, 24rem, 55vh); aspect-ratio: 1; }
.pg__cell { border: 2px solid var(--c-control); border-radius: var(--radius-sm); background: var(--c-surface); cursor: default; }
.pg__cell:not(:disabled) { cursor: pointer; border-color: var(--c-ink); }
.pg__cell--lit { background: var(--c-accent); border-color: var(--c-accent); }
.pg__cell--on { background: var(--c-ink); }
.pg__bar { display: grid; gap: var(--space-2); justify-items: center; }
.pg__status { margin: 0; font-weight: 700; }
</style>
