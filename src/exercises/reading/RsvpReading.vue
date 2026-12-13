<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue';
import ComprehensionQuiz from '@/components/exercise/ComprehensionQuiz.vue';
import BaseButton from '@/components/common/BaseButton.vue';
import { buildRsvpSchedule } from '@/engines/RsvpEngine.js';
import { planBeats } from '@/engines/BeatEngine.js';
import { countAccuracy } from '@/engines/MovingTargetEngine.js';
import { createScheduler, playTimeline } from '@/core/useScheduler.js';
import { orpIndex, countWords } from '@/core/text.js';
import { beep } from '@/core/useAudio.js';
import { useSettingsStore } from '@/stores/settings.js';
import SpeedControl from '@/components/exercise/SpeedControl.vue';
import { stepSpeed, rescaleDurations, createSpeedTracker } from '@/core/liveSpeed.js';

const props = defineProps({
  params: { type: Object, required: true },
  seed: { type: Number, default: 0 },
  content: { type: Object, required: true },
  paused: Boolean,
});
const emit = defineEmits(['finished', 'progress', 'abort']);

const schedule = buildRsvpSchedule(props.content.text, props.params);
const sched = createScheduler();
const phase = ref('read');
const settings = useSettingsStore();
const tick = ref(false);
const multi = props.params.chunkSize > 1;
const idx = ref(0);
const wpm = ref(props.params.wpm);
const tracker = createSpeedTracker();
const canAdjust = !props.params.metronome; // the metronome has a fixed schedule
const counting = !!(props.params.metronome && props.params.countBeats);
const beats = counting ? planBeats(schedule.totalMs, props.params.metronomeMs ?? 500, props.seed) : null;
const accent = ref(false);
const answer = ref('');
const counted = ref(null); // { entered, actual, accuracy }
let cancelPlay = () => {};
let recorded = -1;

const parts = computed(() => {
  const t = schedule.items[idx.value]?.text ?? '';
  const o = orpIndex(t);
  return { left: t.slice(0, o), mid: t.charAt(o), right: t.slice(o + 1) };
});

function startMetronome() {
  // Regular beat that keeps the inner voice busy. Absolute times, so it never drifts.
  const interval = props.params.metronomeMs ?? 500;
  const t0 = sched.now() + interval;
  let n = 0;
  for (let t = t0; t < t0 + schedule.totalMs; t += interval) {
    const isAccent = !!beats?.accents[n++];
    sched.at(t, () => {
      tick.value = !tick.value;
      accent.value = isAccent;
      if (settings.sound) beep(isAccent ? 990 : 660, isAccent ? 70 : 35, isAccent ? 0.2 : 0.12);
    });
  }
}

onMounted(() => {
  if (props.params.metronome) startMetronome();
  play(0);
});

/** (Re)start the timeline at item `from`, at the current speed. */
function play(from) {
  cancelPlay();
  cancelPlay = playTimeline(
    sched,
    rescaleDurations(schedule.durations, from, props.params.wpm, wpm.value),
    (k) => {
      const i = from + k;
      idx.value = i;
      if (i > recorded) { recorded = i; tracker.record(schedule.items[i].words, wpm.value); }
      emit('progress', (i / schedule.items.length) * 0.9);
    },
    () => { phase.value = counting ? 'count' : 'quiz'; emit('progress', 0.9); },
  );
}

function change(dir) {
  if (!canAdjust || phase.value !== 'read') return;
  const next = stepSpeed(wpm.value, dir);
  if (next === wpm.value) return;
  wpm.value = next;
  play(idx.value);
}
onBeforeUnmount(() => sched.clear());
watch(() => props.paused, (p) => (p ? sched.pause() : sched.resume()));

function submitCount() {
  const entered = Number.parseInt(answer.value, 10);
  const value = Number.isFinite(entered) ? entered : null;
  counted.value = { entered: value, actual: beats.accentCount, accuracy: countAccuracy(beats.accentCount, entered) };
  phase.value = 'quiz';
}

function onQuiz({ correct, total }) {
  emit('progress', 1);
  emit('finished', {
    trainingWpm: tracker.average(props.params.wpm),
    plannedWpm: props.params.wpm,
    speedChanges: tracker.changes,
    words: countWords(props.content.text),
    correct, total, comprehension: correct / total,
    timingJitterMs: Math.round(sched.stats().maxJitterMs * 10) / 10,
    ...(counted.value ? { beatsActual: counted.value.actual, beatsEntered: counted.value.entered, beatsAccuracy: counted.value.accuracy } : {}),
  });
}
</script>

<template>
  <div v-if="phase === 'read'" class="rsvp" role="img" :aria-label="$t('r2.stage')">
    <div class="rsvp__guides" aria-hidden="true" />
    <span v-if="params.metronome" class="beat" :class="{ 'beat--on': tick, 'beat--accent': counting && accent && tick }" aria-hidden="true" />
    <p v-if="multi" class="rsvp__chunk" aria-hidden="true">{{ schedule.items[idx]?.text }}</p>
    <p v-else class="rsvp__word" aria-hidden="true">
      <span class="l">{{ parts.left }}</span><span class="o">{{ parts.mid }}</span><span class="r">{{ parts.right }}</span>
    </p>
    <SpeedControl v-if="canAdjust" class="rsvp__speed" :wpm="wpm" :disabled="paused" @faster="change(1)" @slower="change(-1)" />
  </div>
  <form v-else-if="phase === 'count'" class="rsvp__ask stack" @submit.prevent="submitCount">
    <h2>{{ $t('beats.ask') }}</h2>
    <label class="rsvp__label">{{ $t('beats.label') }}
      <input v-model="answer" type="number" min="0" inputmode="numeric" required autofocus>
    </label>
    <BaseButton type="submit">{{ $t('beats.submit') }}</BaseButton>
  </form>
  <ComprehensionQuiz v-else :questions="content.questions" @done="onQuiz" />
</template>

<style scoped lang="scss">
.rsvp { position: relative; display: grid; place-items: center; min-height: 55vh; }
.rsvp__guides {
  position: absolute; left: 50%; top: 30%; bottom: 30%; width: 0;
  border-left: 2px solid var(--c-control);
}
.rsvp__speed { position: absolute; bottom: 0; left: 0; right: 0; }
.beat { position: absolute; top: 12%; width: 14px; height: 14px; border-radius: 50%; border: 2px solid var(--c-ink-soft); &--on { background: var(--c-ink-soft); }
  &--accent { background: var(--c-accent); border-color: var(--c-accent); transform: scale(1.5); } }
.rsvp__ask { max-width: 24rem; margin: var(--space-8) auto 0; }
.rsvp__label { display: grid; gap: var(--space-2); font-weight: 700; input { font: inherit; min-height: 48px; padding: 0 var(--space-3); border: 2px solid var(--c-control); border-radius: var(--radius-sm); background: var(--c-surface); color: var(--c-ink); } }
.rsvp__chunk { margin: 0; text-align: center; max-width: 44rem; font: 600 clamp(1.5rem, 5vw, 2.4rem) / 1.3 var(--font-read); }
.rsvp__word {
  display: grid; grid-template-columns: 1fr auto 1fr; width: min(100%, 44rem); margin: 0; max-width: none;
  font: 600 clamp(1.8rem, 6vw, 3rem) / 1.2 var(--font-read); white-space: nowrap;
  .l { text-align: right; }
  .o { color: var(--c-accent); font-weight: 700; text-decoration: underline; text-decoration-thickness: 3px; text-underline-offset: 6px; }
  .r { text-align: left; }
}
</style>
