<script setup>
import { ref, onMounted, onBeforeUnmount, watch } from 'vue';
import { buildGapTrials, GAP_DIRECTIONS } from '@/engines/ScanEngine.js';
import { createScheduler } from '@/core/useScheduler.js';
import { bindSpeed } from '@/core/eyeSpeed.js';
import { useKeyboard } from '@/core/useKeyboard.js';

const props = defineProps({
  params: { type: Object, required: true }, // { trials, sizePx, showMs }
  seed: { type: Number, default: 0 },
  paused: Boolean,
  speed: { type: Number, default: 1 }, // pace factor, see core/eyeSpeed.js
});
const emit = defineEmits(['finished', 'progress', 'abort']);

const trials = buildGapTrials(props.seed, props.params.trials);
const sched = createScheduler();
bindSpeed(props, sched);
const i = ref(0);
const phase = ref('wait'); // wait | show | choose
let correct = 0;
let answered = 0;

const GAP = 0.2; // share of the ring that is open
const ANGLE = { right: 0, down: 90, left: 180, up: 270 };
const R = 40;
const C = 2 * Math.PI * R;
const arrows = { up: '↑', right: '→', down: '↓', left: '←' };

function startTrial() {
  phase.value = 'wait';
  // Fixation pause, then one display of at least 500 ms, then the answer: well below 3 changes per second.
  sched.after(900, () => {
    phase.value = 'show';
    sched.after(Math.max(500, props.params.showMs), () => { phase.value = 'choose'; });
  });
}

function answer(dir) {
  if (phase.value !== 'choose' || props.paused) return;
  answered += 1;
  if (dir === trials[i.value].gap) correct += 1;
  emit('progress', answered / trials.length);
  if (answered >= trials.length) {
    emit('finished', {
      accuracy: correct / trials.length, correct, trials: trials.length, sizePx: props.params.sizePx, showMs: props.params.showMs,
    });
    return;
  }
  i.value += 1;
  startTrial();
}

onMounted(startTrial);
onBeforeUnmount(() => sched.clear());
watch(() => props.paused, (p) => (p ? sched.pause() : sched.resume()));
useKeyboard({
  ArrowUp: (e) => { e.preventDefault(); answer('up'); },
  ArrowRight: (e) => { e.preventDefault(); answer('right'); },
  ArrowDown: (e) => { e.preventDefault(); answer('down'); },
  ArrowLeft: (e) => { e.preventDefault(); answer('left'); },
});
</script>

<template>
  <div class="gr">
    <div class="gr__stage" role="img" :aria-label="$t('gap.stage')">
      <svg v-if="phase === 'show'" :width="params.sizePx" :height="params.sizePx" viewBox="0 0 100 100" aria-hidden="true">
        <circle
          cx="50" cy="50" :r="R" fill="none" stroke="currentColor" stroke-width="14"
          :stroke-dasharray="`${C * (1 - GAP)} ${C * GAP}`"
          :transform="`rotate(${ANGLE[trials[i].gap] + GAP * 180} 50 50)`"
        />
      </svg>
      <span v-else class="gr__cross" aria-hidden="true">+</span>
    </div>
    <div class="gr__pad" role="group" :aria-label="$t('gap.which')">
      <button
        v-for="d in GAP_DIRECTIONS" :key="d" class="gr__btn" :class="`gr__btn--${d}`"
        :disabled="phase !== 'choose'" :aria-label="$t(`gap.dir.${d}`)" @click="answer(d)"
      >
        {{ arrows[d] }}
      </button>
    </div>
    <p class="muted">{{ $t('gap.instruction') }}</p>
    <p class="muted num">{{ $t('flash.trial', { n: i + 1, total: trials.length }) }}</p>
  </div>
</template>

<style scoped lang="scss">
.gr { display: grid; gap: var(--space-3); justify-items: center; }
.gr__stage { display: grid; place-items: center; width: min(100%, 20rem); height: 14rem; border: 1px dashed var(--c-line); border-radius: var(--radius-lg); }
.gr__cross { font: 400 2.4rem / 1 var(--font-ui); }
.gr__pad { display: grid; grid-template-columns: repeat(3, 4rem); grid-template-areas: '. up .' 'left . right' '. down .'; gap: var(--space-2); }
.gr__btn { min-height: 56px; font: 700 1.6rem var(--font-ui); border-radius: var(--radius-md); border: 2px solid var(--c-ink); background: var(--c-surface); color: var(--c-ink); cursor: pointer; }
.gr__btn:disabled { opacity: 0.45; cursor: default; }
.gr__btn--up { grid-area: up; } .gr__btn--right { grid-area: right; } .gr__btn--down { grid-area: down; } .gr__btn--left { grid-area: left; }
</style>
