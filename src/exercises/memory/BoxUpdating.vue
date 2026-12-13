<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue';
import BaseButton from '@/components/common/BaseButton.vue';
import { buildUpdating, scoreUpdating } from '@/engines/WorkingMemoryEngine.js';
import { createScheduler, playTimeline } from '@/core/useScheduler.js';

const props = defineProps({
  params: { type: Object, required: true }, // { boxes, updates, startMs, updateMs }
  seed: { type: Number, default: 0 },
  paused: Boolean,
});
const emit = defineEmits(['finished', 'progress', 'abort']);

const task = buildUpdating(props.seed, props.params);
const sched = createScheduler();
const phase = ref('start'); // start | update | answer
const idx = ref(0);
const answers = ref(task.names.map(() => ''));

onMounted(() => {
  const durations = [props.params.startMs, ...task.updates.map(() => props.params.updateMs)];
  playTimeline(
    sched,
    durations,
    (i) => {
      if (i === 0) { phase.value = 'start'; return; }
      phase.value = 'update'; idx.value = i - 1;
      emit('progress', (i / durations.length) * 0.9);
    },
    () => { phase.value = 'answer'; emit('progress', 0.9); },
  );
});
onBeforeUnmount(() => sched.clear());
watch(() => props.paused, (p) => (p ? sched.pause() : sched.resume()));

const current = computed(() => task.updates[idx.value]);
const signed = (d) => (d > 0 ? `+${d}` : `−${Math.abs(d)}`);

function submit() {
  const s = scoreUpdating(task.final, answers.value);
  emit('progress', 1);
  emit('finished', { ...s, accuracy: s.total ? s.correct / s.total : 0, updates: task.updates.length, boxes: task.names.length });
}
</script>

<template>
  <div class="bu">
    <div v-if="phase === 'start'" class="bu__stage" role="status">
      <p class="muted">{{ $t('updating.start') }}</p>
      <ul class="bu__boxes">
        <li v-for="(n, k) in task.names" :key="n" class="bu__box"><span>{{ n }}</span><strong class="num">{{ task.start[k] }}</strong></li>
      </ul>
    </div>
    <div v-else-if="phase === 'update'" class="bu__stage" role="status">
      <p class="muted">{{ $t('updating.change') }}</p>
      <p class="bu__update"><span>{{ task.names[current.box] }}</span> <strong class="num">{{ signed(current.delta) }}</strong></p>
      <p class="muted num">{{ idx + 1 }} / {{ task.updates.length }}</p>
    </div>
    <form v-else class="bu__form stack" @submit.prevent="submit">
      <h2>{{ $t('updating.ask') }}</h2>
      <label v-for="(n, k) in task.names" :key="n" class="bu__row">
        <span>{{ $t('updating.box', { name: n }) }}</span>
        <input v-model="answers[k]" type="number" min="0" max="40" inputmode="numeric" required>
      </label>
      <BaseButton type="submit">{{ $t('updating.submit') }}</BaseButton>
    </form>
  </div>
</template>

<style scoped lang="scss">
.bu { display: grid; justify-items: center; }
.bu__stage { display: grid; place-items: center; gap: var(--space-3); min-height: 45vh; text-align: center; }
.bu__boxes { list-style: none; padding: 0; margin: 0; display: flex; gap: var(--space-3); }
.bu__box { display: grid; gap: var(--space-2); min-width: 5rem; padding: var(--space-3); border: 3px solid var(--c-ink); border-radius: var(--radius-md); font: 700 1.2rem var(--font-ui); strong { font-size: 2.6rem; } }
.bu__update { font: 700 clamp(2.4rem, 9vw, 4rem) / 1.2 var(--font-ui); margin: 0; strong { color: var(--c-accent); } }
.bu__form { width: min(100%, 22rem); }
.bu__row { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); font: 700 1.2rem var(--font-ui); input { width: 6rem; font: 700 1.2rem var(--font-ui); min-height: 48px; padding: 0 var(--space-3); border: 2px solid var(--c-control); border-radius: var(--radius-sm); background: var(--c-surface); color: var(--c-ink); } }
</style>
