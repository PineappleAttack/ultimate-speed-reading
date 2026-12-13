<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from 'vue';
import ComprehensionQuiz from '@/components/exercise/ComprehensionQuiz.vue';
import { createScheduler, playTimeline } from '@/core/useScheduler.js';
import { msPerWord } from '@/core/wpm.js';
import { countWords } from '@/core/text.js';
import { useReducedMotion } from '@/core/useReducedMotion.js';
import SpeedControl from '@/components/exercise/SpeedControl.vue';
import { stepSpeed, rescaleDurations, createSpeedTracker } from '@/core/liveSpeed.js';

const props = defineProps({
  params: { type: Object, required: true }, // { wpm, column, fade, lines }
  seed: { type: Number, default: 0 },
  content: { type: Object, required: true },
  paused: Boolean,
});
const emit = defineEmits(['finished', 'progress', 'abort']);

const sched = createScheduler();
const reduced = useReducedMotion();
const phase = ref('read');
const root = ref(null);
const art = ref(null);
const bar = ref({ y: 0, h: 0, x: 0, w: 0 });
const paragraphs = props.content.text.split(/\n\s*\n/).map((p) => p.split(/\s+/).filter(Boolean));
const wpm = ref(props.params.wpm);
const tracker = createSpeedTracker();
const lineIdx = ref(0);
const readStart = ref(0); // first word of the current bar position (R8 hides what is behind it)
let durations = [];
let cancelPlay = () => {};
let recorded = -1;
let spans = [];
let lines = []; // { start, end } word index ranges, one per visual line

/** Group words into visual lines by their vertical position. */
function measure() {
  spans = [...root.value.querySelectorAll('[data-w]')];
  const rows = [];
  let top = null;
  spans.forEach((el, i) => {
    const t = el.offsetTop;
    if (top === null || Math.abs(t - top) > 2) { rows.push({ start: i, end: i }); top = t; }
    rows[rows.length - 1].end = i;
  });
  // The bar may cover several visual lines at once (R9).
  const n = Math.max(1, props.params.lines ?? 1);
  const out = [];
  for (let k = 0; k < rows.length; k += n) out.push({ start: rows[k].start, end: rows[Math.min(k + n, rows.length) - 1].end });
  return out;
}

function place(i) {
  const l = lines[i];
  if (!l || !spans[l.start]) return;
  const first = spans[l.start];
  const last = spans[l.end];
  readStart.value = l.start;
  // Full column width: a hyphenated word can span two lines, so word boxes are unreliable for width.
  bar.value = { y: first.offsetTop, h: last.offsetTop + last.offsetHeight - first.offsetTop, x: 0, w: art.value.clientWidth };
  first.scrollIntoView?.({ block: 'center', behavior: reduced.value ? 'auto' : 'smooth' });
}

/** (Re)start at line `from`, at the current speed. */
function play(from) {
  cancelPlay();
  cancelPlay = playTimeline(
    sched,
    rescaleDurations(durations, from, props.params.wpm, wpm.value),
    (k) => {
      const i = from + k;
      lineIdx.value = i;
      place(i);
      if (i > recorded) { recorded = i; tracker.record(lines[i].end - lines[i].start + 1, wpm.value); }
      emit('progress', (i / lines.length) * 0.9);
    },
    () => { phase.value = 'quiz'; emit('progress', 0.9); },
  );
}

function change(dir) {
  if (phase.value !== 'read') return;
  const next = stepSpeed(wpm.value, dir);
  if (next === wpm.value) return;
  wpm.value = next;
  play(lineIdx.value);
}

let ro = null;
onMounted(async () => {
  await nextTick();
  lines = measure();
  const base = msPerWord(props.params.wpm);
  durations = lines.map((l) => (l.end - l.start + 1) * base);
  play(0);
  // Re-measure positions (not timing) when the layout changes.
  if (typeof ResizeObserver !== 'undefined') ro = new ResizeObserver(() => { spans = [...root.value.querySelectorAll('[data-w]')]; });
});
onBeforeUnmount(() => { sched.clear(); ro?.disconnect(); });
watch(() => props.paused, (p) => (p ? sched.pause() : sched.resume()));

const barStyle = computed(() => ({
  transform: `translate(${bar.value.x}px, ${bar.value.y}px)`,
  height: `${bar.value.h}px`,
  width: `${bar.value.w}px`,
}));

function onQuiz({ correct, total }) {
  emit('progress', 1);
  emit('finished', {
    trainingWpm: tracker.average(props.params.wpm),
    plannedWpm: props.params.wpm,
    speedChanges: tracker.changes,
    words: countWords(props.content.text),
    lines: lines.length,
    column: !!props.params.column,
    fade: !!props.params.fade,
    lineSpan: props.params.lines ?? 1,
    correct, total, comprehension: correct / total,
    timingJitterMs: Math.round(sched.stats().maxJitterMs * 10) / 10,
  });
}
const idxFor = (pi, k) => paragraphs.slice(0, pi).reduce((n, p) => n + p.length, 0) + k;
</script>

<template>
  <div v-if="phase === 'read'" ref="root" class="pacer" :class="{ 'pacer--col': params.column }">
    <article ref="art" class="reading-text pacer__text" :lang="content.lang || 'de'">
      <p v-for="(p, pi) in paragraphs" :key="pi">
        <template v-for="(w, k) in p" :key="idxFor(pi, k)"><span data-w :class="{ 'pacer__gone': params.fade && idxFor(pi, k) < readStart }">{{ w }}</span>{{ ' ' }}</template>
      </p>
      <div class="pacer__bar" :style="barStyle" aria-hidden="true" />
    </article>
    <SpeedControl class="pacer__speed" :wpm="wpm" :disabled="paused" @faster="change(1)" @slower="change(-1)" />
  </div>
  <ComprehensionQuiz v-else :questions="content.questions" @done="onQuiz" />
</template>

<style scoped lang="scss">
.pacer { display: flex; flex-direction: column; align-items: center; }
.pacer__speed { position: sticky; bottom: 0; background: var(--c-paper); width: 100%; z-index: 2; }
.pacer__text { position: relative; }
.pacer--col .pacer__text { max-width: 25ch; font-size: var(--reader-size); }
.pacer__bar {
  position: absolute; left: 0; top: 0; pointer-events: none;
  background: color-mix(in srgb, var(--c-accent) 18%, transparent);
  border-left: 4px solid var(--c-accent);
  transition: transform 0.12s linear;
}
.pacer__gone { opacity: 0.1; transition: opacity 0.2s; }
@media (prefers-reduced-motion: reduce) { .pacer__bar { transition: none; } }
</style>
