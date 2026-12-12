<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue';
import { createSpanSession } from '@/engines/SpanEngine.js';
import { createScheduler } from '@/core/useScheduler.js';
import { createRandom } from '@/core/useRandom.js';
import { beep } from '@/core/useAudio.js';
import { useSettingsStore } from '@/stores/settings.js';
import { useI18n } from 'vue-i18n';

const props = defineProps({
  params: { type: Object, required: true }, // { kind: 'simon'|'corsi', start, onMs, gapMs, backward? }
  seed: { type: Number, default: 0 },
  paused: Boolean,
});
const emit = defineEmits(['finished', 'progress', 'abort']);

const { t } = useI18n();
const settings = useSettingsStore();
const simon = props.params.kind === 'simon';

// Simon: colour + shape + position + tone, so no single signal is needed.
const SIMON = [
  { glyph: '▲', color: '#c2255c', tone: 330, name: 'simon.topLeft' },
  { glyph: '●', color: '#1c7ed6', tone: 415, name: 'simon.topRight' },
  { glyph: '■', color: '#2f9e44', tone: 262, name: 'simon.bottomLeft' },
  { glyph: '◆', color: '#e8890c', tone: 523, name: 'simon.bottomRight' },
];

/** Corsi: nine irregular block positions, seeded, with a minimum distance between blocks. */
function corsiPositions(seed) {
  const r = createRandom(seed);
  const pts = [];
  let guard = 0;
  while (pts.length < 9 && guard++ < 2000) {
    const p = { x: 0.08 + r.next() * 0.84, y: 0.08 + r.next() * 0.84 };
    if (pts.every((q) => Math.hypot(q.x - p.x, q.y - p.y) > 0.22)) pts.push(p);
  }
  return pts;
}
const items = simon
  ? SIMON.map((s, i) => ({ id: String(i), ...s }))
  : corsiPositions(props.seed ^ 0x9e3779b9).map((p, i) => ({ id: String(i), x: p.x, y: p.y }));

const session = createSpanSession({
  start: props.params.start, seed: props.seed, noRepeat: !simon,
  symbols: () => items.map((i) => i.id).join(''),
});
const sched = createScheduler();
const phase = ref('present');
const lit = ref(null);
const entered = ref([]);
const feedback = ref(null);
const spanNow = ref(session.span);

function present() {
  phase.value = 'present'; entered.value = []; feedback.value = null; spanNow.value = session.span;
  let tt = sched.now() + 900;
  for (const id of session.sequence) {
    sched.at(tt, () => {
      lit.value = id;
      if (simon && settings.sound) beep(SIMON[Number(id)].tone, props.params.onMs - 40, 0.18);
    });
    sched.at(tt + props.params.onMs, () => { lit.value = null; });
    tt += props.params.onMs + props.params.gapMs;
  }
  sched.at(tt, () => { phase.value = 'recall'; });
}

function tap(id) {
  if (phase.value !== 'recall' || props.paused) return;
  lit.value = id;
  if (simon && settings.sound) beep(SIMON[Number(id)].tone, 150, 0.15);
  setTimeout(() => { if (lit.value === id) lit.value = null; }, 180);
  entered.value.push(id);
  if (entered.value.length === session.sequence.length) submit();
}

function submit() {
  const ok = session.submit(entered.value, !!props.params.backward);
  feedback.value = ok;
  phase.value = 'feedback';
  emit('progress', Math.min(0.95, session.trials / 12));
  sched.after(1100, () => {
    if (session.over) {
      emit('progress', 1);
      emit('finished', {
        maxSpan: session.best || props.params.start - 1, trials: session.trials,
        correctTrials: session.correctTrials, kind: props.params.kind, backward: !!props.params.backward,
      });
    } else present();
  });
}

const label = (it) => (simon ? t(it.name) : t('corsi.block', { n: Number(it.id) + 1 }));
const statusText = computed(() => {
  if (phase.value === 'present') return t('board.watch');
  if (phase.value === 'recall') return t(props.params.backward ? 'board.repeatBackward' : 'board.repeat', { n: entered.value.length, total: session.sequence.length });
  return feedback.value ? t('m1.correct') : t('m1.wrong');
});

onMounted(present);
onBeforeUnmount(() => sched.clear());
watch(() => props.paused, (p) => (p ? sched.pause() : sched.resume()));
</script>

<template>
  <div class="bs">
    <p class="muted num">{{ $t('board.length', { n: spanNow }) }}</p>
    <div class="bs__board" :class="simon ? 'bs__board--simon' : 'bs__board--corsi'">
      <button
        v-for="it in items" :key="it.id" class="pad" :class="{ 'pad--lit': lit === it.id }"
        :style="simon ? { '--c': it.color } : { left: `${it.x * 100}%`, top: `${it.y * 100}%` }"
        :disabled="phase !== 'recall'" :aria-label="label(it)" @click="tap(it.id)"
      >
        <span v-if="simon" class="pad__glyph" aria-hidden="true">{{ it.glyph }}</span>
      </button>
    </div>
    <p class="bs__status" role="status">{{ statusText }}</p>
  </div>
</template>

<style scoped lang="scss">
.bs { display: grid; justify-items: center; gap: var(--space-3); }
.bs__board { position: relative; width: min(100%, 26rem); aspect-ratio: 1; }
.bs__board--simon { display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-3); }
.pad { border: 3px solid var(--c-ink); background: var(--c-surface); cursor: pointer; color: var(--c-ink); }
.pad:disabled { cursor: default; }
.bs__board--simon .pad { border-radius: var(--radius-lg); background: color-mix(in srgb, var(--c) 28%, var(--c-surface)); font-size: 3.4rem; }
.bs__board--simon .pad--lit { background: var(--c); color: #111; transform: scale(1.04); }
.bs__board--corsi .pad { position: absolute; width: 16%; aspect-ratio: 1; transform: translate(-50%, -50%); border-radius: var(--radius-sm); background: var(--c-line); }
.bs__board--corsi .pad--lit { background: var(--c-accent); border-color: var(--c-accent); }
.pad__glyph { pointer-events: none; }
.bs__status { margin: 0; font-weight: 700; min-height: 1.5em; }
</style>
