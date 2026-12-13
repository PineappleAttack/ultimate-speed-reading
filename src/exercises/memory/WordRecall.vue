<script setup>
import { ref, onMounted, onBeforeUnmount, watch } from 'vue';
import BaseButton from '@/components/common/BaseButton.vue';
import { pickWords, scoreRecall } from '@/engines/RecallEngine.js';
import { createScheduler, playTimeline } from '@/core/useScheduler.js';

const props = defineProps({
  params: { type: Object, required: true }, // { count, showMs }
  seed: { type: Number, default: 0 },
  content: { type: Object, required: true }, // wordlists
  paused: Boolean,
});
const emit = defineEmits(['finished', 'progress', 'abort']);

const pool = props.content.levels.flat();
const words = pickWords(props.seed, pool, props.params.count);
const sched = createScheduler();
const phase = ref('study');
const idx = ref(0);
const typed = ref('');

onMounted(() => {
  playTimeline(
    sched,
    words.map(() => props.params.showMs),
    (i) => { idx.value = i; emit('progress', (i / words.length) * 0.8); },
    () => { phase.value = 'recall'; emit('progress', 0.8); },
  );
});
onBeforeUnmount(() => sched.clear());
watch(() => props.paused, (p) => (p ? sched.pause() : sched.resume()));

function submit() {
  const s = scoreRecall(words, typed.value);
  emit('progress', 1);
  emit('finished', { ...s });
}
</script>

<template>
  <div class="wr">
    <div v-if="phase === 'study'" class="wr__stage" role="img" :aria-label="$t('recall.stage')">
      <p class="wr__word" aria-hidden="true">{{ words[idx] }}</p>
      <p class="muted num">{{ idx + 1 }} / {{ words.length }}</p>
    </div>
    <form v-else class="stack wr__form" @submit.prevent="submit">
      <h2>{{ $t('recall.ask', { n: words.length }) }}</h2>
      <label class="wr__label">{{ $t('recall.label') }}
        <textarea v-model="typed" rows="8" autofocus autocapitalize="off" autocomplete="off" spellcheck="false" />
      </label>
      <BaseButton type="submit">{{ $t('recall.submit') }}</BaseButton>
    </form>
  </div>
</template>

<style scoped lang="scss">
.wr { display: grid; justify-items: center; }
.wr__stage { display: grid; place-items: center; min-height: 50vh; text-align: center; }
.wr__word { font: 700 clamp(2.2rem, 8vw, 4rem) / 1.2 var(--font-read); margin: 0; }
.wr__form { width: min(100%, 32rem); }
.wr__label { display: grid; gap: var(--space-2); font-weight: 700; textarea { font: 400 1.1rem var(--font-ui); padding: var(--space-3); border: 2px solid var(--c-control); border-radius: var(--radius-md); background: var(--c-surface); color: var(--c-ink); } }
</style>
