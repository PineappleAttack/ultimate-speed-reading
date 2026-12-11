<script setup>
import { ref, onMounted, onBeforeUnmount, watch } from 'vue';
import { buildFlashTrials, flashOffset, summariseFlash } from '@/engines/StreamEngine.js';
import { createScheduler } from '@/core/useScheduler.js';
import { getRefreshRate, toFrames } from '@/core/useRefreshRate.js';

const props = defineProps({
  params: { type: Object, required: true }, // { trials, distances, flashMs }
  seed: { type: Number, default: 0 },
  paused: Boolean,
});
const emit = defineEmits(['finished', 'progress', 'abort']);

const trials = buildFlashTrials(props.seed, props.params);
const sched = createScheduler();
const stage = ref(null);
const i = ref(0);
const phase = ref('wait'); // wait | flash | choose
const offset = ref({ x: 0, y: 0 });
const results = [];
let raf = 0;
let flashFrames = 0;
let rafRunning = false;

function startTrial() {
  phase.value = 'wait';
  // Fixation, then the flash. At least 1.2 s per trial keeps us far below 3 flashes per second.
  sched.after(900 + (i.value % 3) * 150, flash);
}

function flash() {
  const box = { width: stage.value.clientWidth, height: stage.value.clientHeight };
  offset.value = flashOffset(trials[i.value], box);
  flashFrames = toFrames(props.params.flashMs, getRefreshRate()).frames;
  phase.value = 'flash';
  // Count real frames so the duration is a whole number of display frames.
  let n = 0;
  rafRunning = true;
  const tick = () => {
    if (!rafRunning) return;
    n += 1;
    if (n > flashFrames) { rafRunning = false; phase.value = 'choose'; return; }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
}

function choose(letter) {
  const t = trials[i.value];
  results.push({ correct: letter === t.letter, far: t.far });
  emit('progress', results.length / trials.length);
  if (results.length >= trials.length) {
    const s = summariseFlash(results);
    emit('finished', { ...s, trials: trials.length, flashFrames, hz: getRefreshRate() });
    return;
  }
  i.value += 1;
  startTrial();
}

onMounted(startTrial);
onBeforeUnmount(() => { sched.clear(); rafRunning = false; cancelAnimationFrame(raf); });
watch(() => props.paused, (p) => (p ? sched.pause() : sched.resume()));
</script>

<template>
  <div class="pf">
    <div ref="stage" class="pf__stage" role="img" :aria-label="$t('flash.stage')">
      <span class="pf__cross" aria-hidden="true">+</span>
      <span
        v-if="phase === 'flash'" class="pf__flash" aria-hidden="true"
        :style="{ transform: `translate3d(${offset.x}px, ${offset.y}px, 0)` }"
      >{{ trials[i].letter }}</span>
    </div>
    <div v-if="phase === 'choose'" class="pf__choices" role="group" :aria-label="$t('flash.which')">
      <button v-for="c in trials[i].choices" :key="c" class="pf__opt" @click="choose(c)">{{ c }}</button>
    </div>
    <p v-else class="muted">{{ $t('flash.instruction') }}</p>
    <p class="muted num">{{ $t('flash.trial', { n: i + 1, total: trials.length }) }}</p>
  </div>
</template>

<style scoped lang="scss">
.pf { display: grid; gap: var(--space-3); justify-items: center; }
.pf__stage { position: relative; width: 100%; height: 52vh; min-height: 18rem; display: grid; place-items: center; border: 1px dashed var(--c-line); border-radius: var(--radius-lg); overflow: hidden; }
.pf__cross { font: 400 2.4rem / 1 var(--font-ui); color: var(--c-ink); }
.pf__flash { position: absolute; font: 700 2.6rem / 1 var(--font-ui); color: var(--c-ink); will-change: transform; }
.pf__choices { display: flex; gap: var(--space-3); }
.pf__opt { min-width: 4rem; min-height: 56px; font: 700 1.6rem var(--font-ui); border-radius: var(--radius-md); border: 2px solid var(--c-ink); background: var(--c-surface); color: var(--c-ink); cursor: pointer; }
</style>
