<script setup>
import { ref, onMounted, onBeforeUnmount, watch } from 'vue';
import { buildReturnTrials } from '@/engines/SweepEngine.js';
import { createScheduler } from '@/core/useScheduler.js';
import { bindSpeed } from '@/core/eyeSpeed.js';
import { useKeyboard } from '@/core/useKeyboard.js';
import { useReducedMotion } from '@/core/useReducedMotion.js';

const props = defineProps({
  params: { type: Object, required: true }, // { trials, lines, widthPct, showMs }
  seed: { type: Number, default: 0 },
  paused: Boolean,
  speed: { type: Number, default: 1 }, // pace factor, see core/eyeSpeed.js
});
const emit = defineEmits(['finished', 'progress', 'abort']);

const reduced = useReducedMotion();
const { trials, page } = buildReturnTrials(props.seed, { trials: props.params.trials, lines: props.params.lines });
const sched = createScheduler();
bindSpeed(props, sched);
const i = ref(0);
const phase = ref('wait'); // wait | show | choose
let correct = 0;
let answered = 0;

function startTrial() {
  phase.value = 'wait';
  // Rest on the dot at the line end, then one display of at least 400 ms: well below 3 changes per second.
  sched.after(trials[i.value].waitMs, () => {
    phase.value = 'show';
    const ms = Math.max(400, props.params.showMs) * (reduced.value ? 1.4 : 1);
    sched.after(ms, () => { phase.value = 'choose'; });
  });
}

function answer(k) {
  if (phase.value !== 'choose' || props.paused) return;
  const t = trials[i.value];
  answered += 1;
  if (t.options[k] === t.code) correct += 1;
  emit('progress', answered / trials.length);
  if (answered >= trials.length) {
    emit('finished', {
      accuracy: correct / trials.length, correct, trials: trials.length,
      widthPct: props.params.widthPct, showMs: props.params.showMs,
    });
    return;
  }
  i.value += 1;
  startTrial();
}

onMounted(startTrial);
onBeforeUnmount(() => sched.clear());
watch(() => props.paused, (p) => (p ? sched.pause() : sched.resume()));
useKeyboard(Object.fromEntries([1, 2, 3, 4].map((n) => [String(n), () => answer(n - 1)])));

const isFrom = (row) => row === trials[i.value].line;
const isTo = (row) => row === trials[i.value].line + 1;
</script>

<template>
  <div class="lr">
    <div class="lr__stage eye-stage" role="img" :aria-label="$t('sweep.stage')">
      <div class="lr__page" :style="{ width: `${params.widthPct}%` }" aria-hidden="true">
        <div v-for="(row, r) in page" :key="r" class="lr__line" :class="{ 'lr__line--on': isFrom(r) || isTo(r) }">
          <span class="lr__slot">
            <span v-if="isTo(r) && phase === 'show'" class="lr__code">{{ trials[i].code }}</span>
            <span v-else class="lr__bar lr__bar--first" />
          </span>
          <span v-for="(len, w) in row.slice(1)" :key="w" class="lr__bar" :style="{ flexGrow: len }" />
          <span class="lr__end">
            <span v-if="isFrom(r) && phase === 'wait'" class="lr__dot" />
          </span>
        </div>
      </div>
    </div>
    <div class="lr__opts" role="group" :aria-label="$t('sweep.which')">
      <button
        v-for="(o, k) in trials[i].options" :key="`${i}-${o}`" class="lr__opt"
        :disabled="phase !== 'choose'" :aria-keyshortcuts="String(k + 1)" @click="answer(k)"
      >
        <!-- The choices stay hidden until the code is gone, so they cannot be read beforehand. -->
        {{ phase === 'choose' ? o : '···' }}
      </button>
    </div>
    <p class="muted">{{ $t('sweep.instruction') }}</p>
    <p class="muted num">{{ $t('flash.trial', { n: i + 1, total: trials.length }) }}</p>
  </div>
</template>

<style scoped lang="scss">
.lr { display: grid; gap: var(--space-3); justify-items: center; }
.lr__stage { width: 100%; padding: var(--space-6) var(--space-4); display: grid; justify-items: center; }
.lr__page { display: grid; gap: var(--space-4); }
.lr__line { display: flex; align-items: center; gap: 0.7em; height: 2.4rem; opacity: 0.45; }
.lr__line--on { opacity: 1; }
.lr__slot { flex: 0 0 4.2rem; display: flex; align-items: center; }
.lr__bar--first { width: 100%; }
.lr__bar { display: inline-block; height: 0.55rem; min-width: 0.8em; border-radius: 0.3rem; background: var(--c-control); }
.lr__code { font: 700 1.5rem / 1 var(--font-ui); letter-spacing: 0.08em; color: var(--c-ink); }
.lr__end { flex: 0 0 1.4rem; display: grid; place-items: center; }
.lr__dot { width: 0.9rem; height: 0.9rem; border-radius: 50%; background: var(--c-ink); }
.lr__opts { display: grid; grid-template-columns: repeat(4, minmax(4.5rem, 1fr)); gap: var(--space-2); width: min(100%, 26rem); }
.lr__opt { min-height: 52px; font: 700 1.2rem var(--font-ui); letter-spacing: 0.06em; border-radius: var(--radius-md); border: 2px solid var(--c-ink); background: var(--c-surface); color: var(--c-ink); cursor: pointer; }
.lr__opt:not(:disabled):hover { background: var(--c-paper); }
.lr__opt:disabled { opacity: 0.45; cursor: default; }
</style>
