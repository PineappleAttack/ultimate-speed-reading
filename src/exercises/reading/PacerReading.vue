<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from 'vue';
import ComprehensionQuiz from '@/components/exercise/ComprehensionQuiz.vue';
import { createScheduler, playTimeline } from '@/core/useScheduler.js';
import { msPerWord } from '@/core/wpm.js';
import { countWords } from '@/core/text.js';
import { useReducedMotion } from '@/core/useReducedMotion.js';

const props = defineProps({
  params: { type: Object, required: true }, // { wpm, column }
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
let spans = [];
let lines = []; // { start, end } word index ranges, one per visual line

/** Group words into visual lines by their vertical position. */
function measure() {
  spans = [...root.value.querySelectorAll('[data-w]')];
  const out = [];
  let top = null;
  spans.forEach((el, i) => {
    const t = el.offsetTop;
    if (top === null || Math.abs(t - top) > 2) { out.push({ start: i, end: i }); top = t; }
    out[out.length - 1].end = i;
  });
  return out;
}

function place(i) {
  const l = lines[i];
  if (!l || !spans[l.start]) return;
  const first = spans[l.start];
  // Full column width: a hyphenated word can span two lines, so word boxes are unreliable for width.
  bar.value = { y: first.offsetTop, h: first.offsetHeight, x: 0, w: art.value.clientWidth };
  first.scrollIntoView?.({ block: 'center', behavior: reduced.value ? 'auto' : 'smooth' });
}

let ro = null;
onMounted(async () => {
  await nextTick();
  lines = measure();
  const base = msPerWord(props.params.wpm);
  const durations = lines.map((l) => (l.end - l.start + 1) * base);
  playTimeline(
    sched,
    durations,
    (i) => { place(i); emit('progress', (i / lines.length) * 0.9); },
    () => { phase.value = 'quiz'; emit('progress', 0.9); },
  );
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
    trainingWpm: props.params.wpm,
    words: countWords(props.content.text),
    lines: lines.length,
    column: !!props.params.column,
    correct, total, comprehension: correct / total,
    timingJitterMs: Math.round(sched.stats().maxJitterMs * 10) / 10,
  });
}
const idxFor = (pi, k) => paragraphs.slice(0, pi).reduce((n, p) => n + p.length, 0) + k;
</script>

<template>
  <div v-if="phase === 'read'" ref="root" class="pacer" :class="{ 'pacer--col': params.column }">
    <article ref="art" class="reading-text pacer__text" lang="de">
      <p v-for="(p, pi) in paragraphs" :key="pi">
        <template v-for="(w, k) in p" :key="idxFor(pi, k)"><span data-w>{{ w }}</span>{{ ' ' }}</template>
      </p>
      <div class="pacer__bar" :style="barStyle" aria-hidden="true" />
    </article>
  </div>
  <ComprehensionQuiz v-else :questions="content.questions" @done="onQuiz" />
</template>

<style scoped lang="scss">
.pacer { display: flex; justify-content: center; }
.pacer__text { position: relative; }
.pacer--col .pacer__text { max-width: 25ch; font-size: var(--reader-size); }
.pacer__bar {
  position: absolute; left: 0; top: 0; pointer-events: none;
  background: color-mix(in srgb, var(--c-accent) 18%, transparent);
  border-left: 4px solid var(--c-accent);
  transition: transform 0.12s linear;
}
@media (prefers-reduced-motion: reduce) { .pacer__bar { transition: none; } }
</style>
