<script setup>
import { ref, reactive, onMounted, onBeforeUnmount, watch } from 'vue';
import BaseButton from '@/components/common/BaseButton.vue';
import { buildAssociations, askOrder, scoreAssociations } from '@/engines/WorkingMemoryEngine.js';
import { useSettingsStore } from '@/stores/settings.js';
import { createScheduler, playTimeline } from '@/core/useScheduler.js';

const props = defineProps({
  params: { type: Object, required: true }, // { pairs, studyMs }
  seed: { type: Number, default: 0 },
  paused: Boolean,
});
const emit = defineEmits(['finished', 'progress', 'abort']);

const pairs = buildAssociations(props.seed, props.params.pairs, useSettingsStore().language);
const order = askOrder(props.seed, pairs.length);
const sched = createScheduler();
const phase = ref('study');
const idx = ref(0);
const answers = reactive({});

onMounted(() => {
  playTimeline(
    sched,
    pairs.map(() => props.params.studyMs),
    (i) => { idx.value = i; emit('progress', (i / pairs.length) * 0.8); },
    () => { phase.value = 'recall'; emit('progress', 0.8); },
  );
});
onBeforeUnmount(() => sched.clear());
watch(() => props.paused, (p) => (p ? sched.pause() : sched.resume()));

function submit() {
  const s = scoreAssociations(pairs, answers);
  emit('progress', 1);
  emit('finished', { ...s, accuracy: s.total ? s.correct / s.total : 0, studyMs: props.params.studyMs });
}
</script>

<template>
  <div class="nn">
    <div v-if="phase === 'study'" class="nn__stage" role="status">
      <p class="nn__pair"><span>{{ pairs[idx].name }}</span> <span aria-hidden="true">→</span> <span class="nn__num">{{ pairs[idx].number }}</span></p>
      <p class="muted num">{{ idx + 1 }} / {{ pairs.length }}</p>
    </div>
    <form v-else class="nn__form stack" @submit.prevent="submit">
      <h2>{{ $t('names.ask') }}</h2>
      <label v-for="k in order" :key="pairs[k].name" class="nn__row">
        <span>{{ pairs[k].name }}</span>
        <input v-model="answers[pairs[k].name]" type="number" min="0" max="99" inputmode="numeric" :aria-label="$t('names.numberFor', { name: pairs[k].name })">
      </label>
      <BaseButton type="submit">{{ $t('names.submit') }}</BaseButton>
    </form>
  </div>
</template>

<style scoped lang="scss">
.nn { display: grid; justify-items: center; }
.nn__stage { display: grid; place-items: center; min-height: 50vh; text-align: center; }
.nn__pair { font: 700 clamp(2rem, 8vw, 3.6rem) / 1.2 var(--font-read); margin: 0; }
.nn__num { font-family: var(--font-ui); color: var(--c-accent); }
.nn__form { width: min(100%, 24rem); }
.nn__row { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); font: 700 1.2rem var(--font-read); input { width: 6rem; font: 700 1.2rem var(--font-ui); min-height: 48px; padding: 0 var(--space-3); border: 2px solid var(--c-control); border-radius: var(--radius-sm); background: var(--c-surface); color: var(--c-ink); } }
</style>
