<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from 'vue';
import BaseButton from '@/components/common/BaseButton.vue';
import { scoreSentence } from '@/engines/RecallEngine.js';
import { createRandom } from '@/core/useRandom.js';
import { createScheduler } from '@/core/useScheduler.js';
import { getRefreshRate, toFrames } from '@/core/useRefreshRate.js';

const props = defineProps({
  params: { type: Object, required: true }, // { trials, displayMs }
  seed: { type: Number, default: 0 },
  content: { type: Object, required: true }, // sentences.json
  paused: Boolean,
});
const emit = defineEmits(['finished', 'progress', 'abort']);

const list = createRandom(props.seed).shuffle(props.content.sentences).slice(0, props.params.trials);
const showMs = toFrames(props.params.displayMs, getRefreshRate()).ms;
const sched = createScheduler();
const trial = ref(0);
const phase = ref('fixate'); // fixate | show | type
const typed = ref('');
const input = ref(null);
const scores = [];
const current = computed(() => list[trial.value]);

function play() {
  phase.value = 'fixate';
  typed.value = '';
  const t0 = sched.now();
  sched.at(t0 + 700, () => { phase.value = 'show'; });
  sched.at(t0 + 700 + showMs, async () => {
    phase.value = 'type';
    await nextTick();
    input.value?.focus();
  });
}

function submit() {
  scores.push(scoreSentence(current.value.text, typed.value));
  emit('progress', scores.length / list.length);
  if (trial.value + 1 >= list.length) {
    const hits = scores.reduce((s, x) => s + x.hits, 0);
    const total = scores.reduce((s, x) => s + x.total, 0);
    emit('finished', {
      accuracy: total ? hits / total : 0, wordsHit: hits, wordsTotal: total,
      trials: list.length, displayMs: showMs, extraWords: scores.reduce((s, x) => s + x.extra, 0),
    });
  } else {
    trial.value += 1;
    play();
  }
}

onMounted(play);
onBeforeUnmount(() => sched.clear());
watch(() => props.paused, (p) => (p ? sched.pause() : sched.resume()));
</script>

<template>
  <div class="fl">
    <p class="muted num">{{ $t('flashsentence.trial', { n: trial + 1, total: list.length }) }}</p>
    <div v-if="phase !== 'type'" class="fl__stage" role="img" :aria-label="$t('flashsentence.stage')">
      <span v-if="phase === 'fixate'" class="fl__cross" aria-hidden="true">+</span>
      <p v-else class="fl__sentence reading-text" :lang="content.lang || 'de'" aria-hidden="true">{{ current.text }}</p>
    </div>
    <form v-else class="fl__form stack" @submit.prevent="submit">
      <label class="fl__label">{{ $t('flashsentence.ask') }}
        <input ref="input" v-model="typed" type="text" autocomplete="off" autocapitalize="off" spellcheck="false">
      </label>
      <BaseButton type="submit">{{ trial + 1 >= list.length ? $t('flashsentence.finish') : $t('flashsentence.next') }}</BaseButton>
    </form>
  </div>
</template>

<style scoped lang="scss">
.fl { display: grid; gap: var(--space-3); justify-items: center; }
.fl__stage { min-height: 40vh; width: 100%; display: grid; place-items: center; text-align: center; }
.fl__cross { font: 300 3rem / 1 var(--font-ui); color: var(--c-ink-soft); }
.fl__sentence { font-size: clamp(1.4rem, 4vw, 2.2rem); max-width: 40rem; margin: 0; }
.fl__form { width: min(100%, 36rem); margin-top: var(--space-8); }
.fl__label { display: grid; gap: var(--space-2); font-weight: 700; input { font: 400 1.1rem var(--font-ui); min-height: 52px; padding: 0 var(--space-3); border: 2px solid var(--c-control); border-radius: var(--radius-md); background: var(--c-surface); color: var(--c-ink); } }
</style>
