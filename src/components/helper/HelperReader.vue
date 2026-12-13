<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue';
import { RouterLink } from 'vue-router';
import BaseButton from '@/components/common/BaseButton.vue';
import SpeedControl from '@/components/exercise/SpeedControl.vue';
import { useSettingsStore } from '@/stores/settings.js';
import { createScheduler, playTimeline } from '@/core/useScheduler.js';
import { useReducedMotion } from '@/core/useReducedMotion.js';
import { useWakeLock } from '@/core/useWakeLock.js';
import { stepSpeed, SPEED_MAX } from '@/core/liveSpeed.js';
import { msPerWord } from '@/core/wpm.js';
import { orpIndex } from '@/core/text.js';
import { clamp } from '@/core/scoring.js';
import { MS_PER_MINUTE, MS_PER_SECOND } from '@/core/time.js';
import {
  MODES, FAST_RSVP_WPM, prepareChapters, chapterOf, pageOf, paragraphsOf, buildSteps, applyRamp,
  prevSentenceStart, nextSentenceStart, percentOf, speedCap, isFlashMode,
} from '@/core/helper/readerModel.js';

const props = defineProps({
  doc: { type: Object, required: true }, // { title, lang, chapters:[{ text }] }
  startIndex: { type: Number, default: 0 },
});
const emit = defineEmits(['position', 'session', 'exit']);

const settings = useSettingsStore();
const reduced = useReducedMotion();
const wake = useWakeLock();
const sched = createScheduler();

// The prepared text is large and never changes, so it stays out of Vue's reactivity.
const { toks, pages, chapterStarts } = prepareChapters(props.doc.chapters);
const total = toks.length;

const clampIdx = (i) => clamp(0, total - 1, Math.floor(Number.isFinite(i) ? i : 0));
const index = ref(clampIdx(props.startIndex));
const mode = ref(MODES.includes(settings.helperMode) ? settings.helperMode : 'rsvp');
const playing = ref(false);
const finished = ref(false);
const breakDue = ref(false);
const pageIdx = ref(pageOf(pages, index.value));
const step = ref({ a: index.value, b: index.value + 1, text: '' });
const bar = ref({ y: 0, h: 0, w: 0 });
const art = ref(null);

// ---- speed and options ----
const isFlash = computed(() => isFlashMode(mode.value));
const usesBar = computed(() => mode.value === 'pacer' || mode.value === 'column');
const cap = computed(() => speedCap(mode.value, settings.photosensitivityAccepted, SPEED_MAX));
const wpm = computed(() => Math.min(settings.helperWpm?.[mode.value] ?? 250, cap.value));
const capped = computed(() => isFlash.value && !settings.photosensitivityAccepted && wpm.value >= FAST_RSVP_WPM);
const stepSize = computed(() => (mode.value === 'rsvp' ? 1 : mode.value === 'chunks' ? settings.helperChunk : settings.helperHighlight));
const percent = computed(() => percentOf(index.value, total));
const chapterIdx = computed(() => chapterOf(chapterStarts, index.value));
const chapterList = props.doc.chapters.map((c, i) => ({ i, title: c.title || String(i + 1) }));

function setWpm(v) { settings.helperWpm = { ...settings.helperWpm, [mode.value]: v }; }
function change(dir) {
  const next = stepSpeed(wpm.value, dir, cap.value);
  if (next === wpm.value) return;
  setWpm(next);
  if (playing.value) play(index.value, { ramp: false });
}

// ---- what is on screen ----
const paragraphs = computed(() => (isFlash.value ? [] : paragraphsOf(toks, pages[pageIdx.value].start, pages[pageIdx.value].end)));
const word = computed(() => {
  const t = step.value.text;
  const o = orpIndex(t);
  return { left: t.slice(0, o), mid: t.charAt(o), right: t.slice(o + 1) };
});
const barStyle = computed(() => ({ transform: `translateY(${bar.value.y}px)`, height: `${bar.value.h}px`, width: `${bar.value.w}px` }));

function textStep(from) {
  const end = Math.min(total, from + Math.max(1, stepSize.value) * 2);
  const s = buildSteps(toks, from, end, { wpm: 250, size: mode.value === 'rsvp' ? 1 : stepSize.value }).steps[0];
  return s ?? { a: from, b: from + 1, text: '' };
}

function spanAt(i) {
  return art.value?.querySelector(`[data-i="${i}"]`) ?? null;
}
function placeBar(i) {
  const el = spanAt(i);
  if (!el || !art.value) return;
  bar.value = { y: el.offsetTop, h: el.offsetHeight, w: art.value.clientWidth };
}
function follow(i) {
  if (usesBar.value) placeBar(i);
  spanAt(i)?.scrollIntoView?.({ block: 'center', behavior: reduced.value ? 'auto' : 'smooth' });
}

/** Show position `i` without playing. */
async function showAt(i) {
  index.value = i;
  pageIdx.value = pageOf(pages, i);
  step.value = isFlash.value ? textStep(i) : { a: i, b: i + (mode.value === 'highlight' ? Math.max(1, stepSize.value) : 1), text: '' };
  if (!isFlash.value) { await nextTick(); if (mode.value !== 'plain') follow(i); }
}

// ---- session bookkeeping (words and active time, kept apart from exercise results) ----
let segStart = 0;
let sWords = 0;
let sMs = 0;
let recorded = 0;
let breakMs = 0;
/** Shorter reading stretches are not reported as a session. */
const MIN_SESSION_MS = MS_PER_SECOND;

let runId = 0;
let cancelPlay = () => {};
const now = () => performance.now();

function halt() {
  runId++;
  cancelPlay(); cancelPlay = () => {};
  sched.clear();
  if (playing.value) {
    const d = now() - segStart;
    sMs += d; breakMs += d;
  }
  playing.value = false;
  wake.release();
}
function flush() {
  if (sWords > 0 && sMs >= MIN_SESSION_MS) {
    emit('session', { words: sWords, ms: Math.round(sMs), wpm: Math.round((sWords / sMs) * MS_PER_MINUTE), mode: mode.value });
  }
  sWords = 0; sMs = 0;
}
function report() {
  emit('position', { index: index.value, total, finished: finished.value, wpm: wpm.value, mode: mode.value, stop: true });
}
function pause() { halt(); flush(); report(); }

function linesOf(page) {
  const out = [];
  let top = null;
  const spans = art.value ? [...art.value.querySelectorAll('[data-i]')] : [];
  spans.forEach((el) => {
    const i = Number(el.dataset.i);
    if (i < page.start || i >= page.end) return;
    if (top === null || Math.abs(el.offsetTop - top) > 2) { out.push({ a: i, b: i + 1 }); top = el.offsetTop; }
    out[out.length - 1].b = i + 1;
  });
  return out;
}

/** (Re)start the timeline at token `from`, at the current speed. */
async function play(from, { ramp }) {
  halt();
  const run = runId;
  finished.value = false;
  playing.value = true;
  index.value = from;
  pageIdx.value = pageOf(pages, from);
  wake.request();
  if (!isFlash.value) await nextTick();
  if (run !== runId) return;
  const page = pages[pageIdx.value];
  let steps;
  let durations;
  if (usesBar.value) {
    const base = msPerWord(wpm.value);
    steps = linesOf(page).filter((l) => l.b > from).map((l) => ({ a: Math.max(l.a, from), b: l.b, text: '' }));
    durations = steps.map((s) => (s.b - s.a) * base);
  } else {
    ({ steps, durations } = buildSteps(toks, from, page.end, { wpm: wpm.value, size: stepSize.value }));
  }
  if (ramp && settings.helperRamp) durations = applyRamp(durations);
  segStart = now();
  cancelPlay = playTimeline(sched, durations, (k) => onStep(steps[k]), () => onPageDone());
}

function onStep(s) {
  step.value = s;
  index.value = s.a;
  const fresh = s.b - Math.max(s.a, recorded);
  if (fresh > 0) { sWords += fresh; recorded = s.b; }
  if (!isFlash.value) follow(s.a);
  emit('position', { index: s.a, total, finished: false, wpm: wpm.value, mode: mode.value, stop: false });
  const limit = settings.helperBreakMin * MS_PER_MINUTE;
  if (limit > 0 && breakMs + (now() - segStart) >= limit) { breakDue.value = true; pause(); }
}

function onPageDone() {
  if (pageIdx.value + 1 < pages.length) { play(pages[pageIdx.value + 1].start, { ramp: false }); return; }
  halt(); flush();
  finished.value = true;
  index.value = Math.max(0, total - 1);
  report();
}

function toggle() {
  if (mode.value === 'plain') return;
  if (playing.value) { pause(); return; }
  breakDue.value = false;
  if (finished.value || index.value >= total - 1) { recorded = 0; play(0, { ramp: true }); return; }
  play(index.value, { ramp: true });
}

function resumeAfterBreak() {
  breakDue.value = false; breakMs = 0;
  toggle();
}

function seek(i) {
  const target = clampIdx(i);
  const was = playing.value;
  finished.value = false;
  if (was) { play(target, { ramp: false }); return; }
  showAt(target);
  report();
}
const back = () => seek(prevSentenceStart(toks, index.value));
const forward = () => seek(nextSentenceStart(toks, index.value));
function goPage(delta) {
  const p = clamp(0, pages.length - 1, pageIdx.value + delta);
  seek(pages[p].start);
  window.scrollTo?.(0, 0);
}

function setMode(m) {
  if (m === mode.value || !MODES.includes(m)) return;
  const was = playing.value;
  const at = index.value;
  halt(); flush();
  mode.value = m;
  settings.helperMode = m;
  showAt(at).then(() => { if (was) play(at, { ramp: false }); });
}

function leave() { pause(); emit('exit'); }
function restart() { finished.value = false; recorded = 0; seek(0); }

// ---- keyboard, visibility, layout ----
function onKey(e) {
  const tag = e.target?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const onControl = tag === 'BUTTON' || tag === 'A';
  if (e.key === ' ' && !onControl) { e.preventDefault(); toggle(); }
  else if (e.key === '[' || e.key === 'ArrowLeft') { e.preventDefault(); back(); }
  else if (e.key === ']' || e.key === 'ArrowRight') { e.preventDefault(); forward(); }
  else if (e.key === 'Escape') leave();
  else if (/^[1-6]$/.test(e.key)) setMode(MODES[Number(e.key) - 1]);
}
function onVisibility() { if (document.hidden && playing.value) pause(); }

let ro = null;
let resizeTimer = 0;
function onResize() {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (!usesBar.value) return;
    if (playing.value) play(index.value, { ramp: false }); else placeBar(index.value);
  }, 200);
}
watch(art, (el) => {
  ro?.disconnect();
  if (el && typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(onResize); ro.observe(el); }
});
watch([() => settings.helperChunk, () => settings.helperHighlight], () => {
  if (playing.value) play(index.value, { ramp: false }); else showAt(index.value);
});

onMounted(() => {
  window.addEventListener('keydown', onKey);
  document.addEventListener('visibilitychange', onVisibility);
  recorded = index.value;
  showAt(index.value);
});
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey);
  document.removeEventListener('visibilitychange', onVisibility);
  clearTimeout(resizeTimer);
  ro?.disconnect();
  halt(); flush(); report();
});

const pageLabel = computed(() => ({ n: pageIdx.value + 1, of: pages.length }));
</script>

<template>
  <div class="helper">
    <header class="helper__head">
      <h1 class="helper__title">{{ doc.title }}</h1>
      <label v-if="chapterList.length > 1" class="opt">{{ $t('helper.chapter') }}
        <select :value="chapterIdx" @change="seek(chapterStarts[Number($event.target.value)])">
          <option v-for="c in chapterList" :key="c.i" :value="c.i">{{ c.title }}</option>
        </select>
      </label>
      <p class="muted num" role="status">{{ $t('helper.percent', { n: percent }) }}</p>
      <BaseButton variant="secondary" @click="leave">{{ $t('helper.leave') }}</BaseButton>
    </header>

    <p v-if="!settings.helperNoteSeen" class="helper__note" role="note">
      {{ $t('helper.speedNote') }}
      <button type="button" class="linklike" @click="settings.helperNoteSeen = true">{{ $t('helper.noteOk') }}</button>
    </p>

    <section class="helper__stage" :aria-label="$t('helper.stage')">
      <div v-if="isFlash" class="rsvp" role="img" :aria-label="$t('helper.stageLabel')" aria-live="off">
        <div class="rsvp__guides" aria-hidden="true" />
        <p v-if="mode === 'rsvp'" class="rsvp__word" aria-hidden="true">
          <span class="l">{{ word.left }}</span><span class="o">{{ word.mid }}</span><span class="r">{{ word.right }}</span>
        </p>
        <p v-else class="rsvp__chunk" aria-hidden="true">{{ step.text }}</p>
      </div>
      <article v-else ref="art" class="reading-text helper__text" :class="{ 'helper__text--col': mode === 'column' }" :lang="doc.lang">
        <p v-for="(p, pi) in paragraphs" :key="`${pageIdx}-${pi}`">
          <template v-for="w in p" :key="w.i"><span :data-i="w.i" :class="{ hl: mode === 'highlight' && w.i >= step.a && w.i < step.b }">{{ w.text }}</span>{{ ' ' }}</template>
        </p>
        <div v-if="usesBar" class="helper__bar" aria-hidden="true" :style="barStyle" />
      </article>
      <div v-if="!isFlash" class="helper__pages">
        <BaseButton variant="secondary" :disabled="pageIdx === 0" @click="goPage(-1)">{{ $t('helper.prevPage') }}</BaseButton>
        <span class="muted num">{{ $t('helper.page', pageLabel) }}</span>
        <BaseButton variant="secondary" :disabled="pageIdx >= pages.length - 1" @click="goPage(1)">{{ $t('helper.nextPage') }}</BaseButton>
      </div>
    </section>

    <p v-if="breakDue" class="helper__banner" role="alert">
      {{ $t('helper.breakText', { n: settings.helperBreakMin }) }}
      <BaseButton @click="resumeAfterBreak">{{ $t('helper.breakContinue') }}</BaseButton>
    </p>
    <p v-if="finished" class="helper__banner" role="status">
      {{ $t('helper.finished') }}
      <BaseButton variant="secondary" @click="restart">{{ $t('helper.again') }}</BaseButton>
    </p>
    <p v-if="capped" class="muted" role="note">
      {{ $t('helper.capNote', { n: FAST_RSVP_WPM }) }} <RouterLink to="/settings">{{ $t('helper.capLink') }}</RouterLink>
    </p>

    <div class="helper__controls">
      <div class="modes" role="radiogroup" :aria-label="$t('helper.modeLabel')">
        <button
          v-for="(m, i) in MODES" :key="m" type="button" role="radio" class="mode"
          :aria-checked="m === mode" :class="{ 'mode--on': m === mode }" :title="$t('helper.key', { k: i + 1 })"
          @click="setMode(m)"
        >
          {{ $t(`helper.mode.${m}`) }}
        </button>
      </div>
      <p class="muted helper__hint">{{ $t(`helper.modeHint.${mode}`) }}</p>

      <div class="row helper__row">
        <BaseButton v-if="mode !== 'plain'" :aria-pressed="playing" @click="toggle">{{ playing ? $t('helper.pause') : $t('helper.start') }}</BaseButton>
        <BaseButton variant="secondary" @click="back">{{ $t('helper.sentenceBack') }}</BaseButton>
        <BaseButton variant="secondary" @click="forward">{{ $t('helper.sentenceForward') }}</BaseButton>
        <label v-if="mode === 'chunks'" class="opt">{{ $t('helper.chunkSize') }}
          <select v-model.number="settings.helperChunk"><option :value="2">2</option><option :value="3">3</option><option :value="4">4</option></select>
        </label>
        <label v-if="mode === 'highlight'" class="opt">{{ $t('helper.highlightWidth') }}
          <select v-model.number="settings.helperHighlight"><option :value="1">1</option><option :value="2">2</option><option :value="3">3</option></select>
        </label>
      </div>

      <SpeedControl v-if="mode !== 'plain'" :wpm="wpm" @faster="change(1)" @slower="change(-1)" />

      <label class="field">{{ $t('helper.position') }}
        <input type="range" min="0" :max="Math.max(0, total - 1)" :value="index" :aria-valuetext="$t('helper.percent', { n: percent })" @change="seek(Number($event.target.value))">
      </label>
    </div>
  </div>
</template>

<style scoped lang="scss">
.helper { max-width: 62rem; margin: 0 auto; padding: var(--space-4) var(--space-4) 0; display: flex; flex-direction: column; min-height: 100vh; }
.helper__head {
  display: flex; align-items: center; gap: var(--space-4); flex-wrap: wrap;
  // Always in view, so the exit button never scrolls away on long texts.
  position: sticky; top: 0; z-index: 3; background: var(--c-paper); border-bottom: 1px solid var(--c-line); padding: var(--space-2) 0;
}
.helper__title { margin: 0; flex: 1; font-size: var(--fs-lg); min-width: 10rem; }
.helper__note, .helper__banner { padding: var(--space-3) var(--space-4); border: 1px solid var(--c-line); border-radius: var(--radius-md); background: var(--c-surface); display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.linklike { all: unset; color: var(--c-accent); text-decoration: underline; cursor: pointer; min-height: 44px; display: inline-flex; align-items: center; &:focus-visible { box-shadow: var(--focus); } }
.helper__stage { flex: 1; padding: var(--space-4) 0; }
.helper__text { margin: 0 auto; position: relative; }
.helper__text--col { max-width: 25ch; }
.helper__text .hl { background: color-mix(in srgb, var(--c-accent) 22%, transparent); border-radius: 3px; box-shadow: 0 0 0 2px color-mix(in srgb, var(--c-accent) 22%, transparent); }
.helper__bar {
  position: absolute; left: 0; top: 0; pointer-events: none;
  background: color-mix(in srgb, var(--c-accent) 18%, transparent);
  border-left: 4px solid var(--c-accent);
  transition: transform 0.12s linear;
}
@media (prefers-reduced-motion: reduce) { .helper__bar { transition: none; } }
:global([data-motion='reduce']) .helper__bar { transition: none; }
.helper__pages { display: flex; gap: var(--space-4); align-items: center; justify-content: center; padding-top: var(--space-4); }
.helper__controls { position: sticky; bottom: 0; background: var(--c-paper); border-top: 1px solid var(--c-line); padding: var(--space-3) 0 var(--space-4); z-index: 2; display: grid; gap: var(--space-2); }
// Phones: the sticky control panel used to fill half the screen. Keep it to about a quarter so the text stays readable.
@media (max-width: 40rem) {
  .helper { padding-inline: var(--space-3); }
  .helper__head { gap: var(--space-2) var(--space-3); padding: var(--space-1) 0; }
  .helper__title { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: var(--fs-md); min-width: 0; }
  .helper__head :deep(.btn) { flex: none; padding: 0 var(--space-3); font-size: var(--fs-sm); }
  .helper__controls { gap: var(--space-1); padding: var(--space-2) 0 calc(var(--space-2) + env(safe-area-inset-bottom)); }
  .helper__hint { display: none; }
  .modes { flex-wrap: nowrap; overflow-x: auto; padding-bottom: 2px; scrollbar-width: none; }
  .mode { flex: none; padding: 0 var(--space-3); }
  .helper__row { gap: var(--space-2); flex-wrap: wrap; :deep(.btn) { padding: 0 var(--space-4); font-size: var(--fs-sm); } }
  .field { grid-template-columns: auto 1fr; align-items: center; gap: var(--space-3); font-size: var(--fs-sm); }
}
.helper__hint { margin: 0; font-size: var(--fs-sm); }
.helper__row { gap: var(--space-3); }
.modes { display: flex; gap: var(--space-2); flex-wrap: wrap; }
.mode { min-height: 44px; padding: 0 var(--space-4); border-radius: var(--radius-pill); border: 2px solid var(--c-control); background: var(--c-surface); color: var(--c-ink); font: 700 var(--fs-sm) var(--font-ui); cursor: pointer; &:focus-visible { box-shadow: var(--focus); } &--on { border-color: var(--c-accent); background: color-mix(in srgb, var(--c-accent) 14%, var(--c-surface)); } }
.opt { display: flex; gap: var(--space-2); align-items: center; font-weight: 700; select { min-height: 44px; border-radius: var(--radius-sm); border: 2px solid var(--c-control); background: var(--c-surface); color: var(--c-ink); font: inherit; padding: 0 var(--space-3); } }
.field { display: grid; gap: var(--space-1); font-weight: 700; input { accent-color: var(--c-accent); min-height: 32px; } }

.rsvp { position: relative; display: grid; place-items: center; min-height: 45vh; }
.rsvp__guides { position: absolute; left: 50%; top: 30%; bottom: 30%; width: 0; border-left: 2px solid var(--c-control); }
.rsvp__chunk { margin: 0; text-align: center; max-width: 44rem; font: 600 clamp(1.5rem, 5vw, 2.4rem) / 1.3 var(--font-read); }
.rsvp__word {
  display: grid; grid-template-columns: 1fr auto 1fr; width: min(100%, 44rem); margin: 0; max-width: none;
  font: 600 clamp(1.8rem, 6vw, 3rem) / 1.2 var(--font-read); white-space: nowrap;
  .l { text-align: right; }
  .o { color: var(--c-accent); font-weight: 700; text-decoration: underline; text-decoration-thickness: 3px; text-underline-offset: 6px; }
  .r { text-align: left; }
}
</style>
