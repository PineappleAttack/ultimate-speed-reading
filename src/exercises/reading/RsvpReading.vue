<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue';
import ComprehensionQuiz from '@/components/exercise/ComprehensionQuiz.vue';
import { buildRsvpSchedule } from '@/engines/RsvpEngine.js';
import { createScheduler, playTimeline } from '@/core/useScheduler.js';
import { orpIndex, countWords } from '@/core/text.js';
import { beep } from '@/core/useAudio.js';
import { useSettingsStore } from '@/stores/settings.js';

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

const parts = computed(() => {
  const t = schedule.items[idx.value]?.text ?? '';
  const o = orpIndex(t);
  return { left: t.slice(0, o), mid: t.charAt(o), right: t.slice(o + 1) };
});

function startMetronome() {
  // Regular beat that keeps the inner voice busy. Absolute times, so it never drifts.
  const interval = props.params.metronomeMs ?? 500;
  const t0 = sched.now() + interval;
  for (let t = t0; t < t0 + schedule.totalMs; t += interval) {
    sched.at(t, () => {
      tick.value = !tick.value;
      if (settings.sound) beep(660, 35, 0.12);
    });
  }
}

onMounted(() => {
  if (props.params.metronome) startMetronome();
  playTimeline(
    sched,
    schedule.durations,
    (i) => { idx.value = i; emit('progress', (i / schedule.items.length) * 0.9); },
    () => { phase.value = 'quiz'; emit('progress', 0.9); },
  );
});
onBeforeUnmount(() => sched.clear());
watch(() => props.paused, (p) => (p ? sched.pause() : sched.resume()));

function onQuiz({ correct, total }) {
  emit('progress', 1);
  emit('finished', {
    trainingWpm: props.params.wpm,
    words: countWords(props.content.text),
    correct, total, comprehension: correct / total,
    timingJitterMs: Math.round(sched.stats().maxJitterMs * 10) / 10,
  });
}
</script>

<template>
  <div v-if="phase === 'read'" class="rsvp" role="img" :aria-label="$t('r2.stage')">
    <div class="rsvp__guides" aria-hidden="true" />
    <span v-if="params.metronome" class="beat" :class="{ 'beat--on': tick }" aria-hidden="true" />
    <p v-if="multi" class="rsvp__chunk" aria-hidden="true">{{ schedule.items[idx]?.text }}</p>
    <p v-else class="rsvp__word" aria-hidden="true">
      <span class="l">{{ parts.left }}</span><span class="o">{{ parts.mid }}</span><span class="r">{{ parts.right }}</span>
    </p>
  </div>
  <ComprehensionQuiz v-else :questions="content.questions" @done="onQuiz" />
</template>

<style scoped lang="scss">
.rsvp { position: relative; display: grid; place-items: center; min-height: 55vh; }
.rsvp__guides {
  position: absolute; left: 50%; top: 30%; bottom: 30%; width: 0;
  border-left: 2px solid var(--c-line);
}
.beat { position: absolute; top: 12%; width: 14px; height: 14px; border-radius: 50%; border: 2px solid var(--c-ink-soft); &--on { background: var(--c-ink-soft); } }
.rsvp__chunk { margin: 0; text-align: center; max-width: 44rem; font: 600 clamp(1.5rem, 5vw, 2.4rem) / 1.3 var(--font-read); }
.rsvp__word {
  display: grid; grid-template-columns: 1fr auto 1fr; width: min(100%, 44rem); margin: 0; max-width: none;
  font: 600 clamp(1.8rem, 6vw, 3rem) / 1.2 var(--font-read); white-space: nowrap;
  .l { text-align: right; }
  .o { color: var(--c-accent); font-weight: 700; text-decoration: underline; text-decoration-thickness: 3px; text-underline-offset: 6px; }
  .r { text-align: left; }
}
</style>
