<script setup>
import { ref, onMounted, onBeforeUnmount, watch } from 'vue';
import BaseButton from '@/components/common/BaseButton.vue';
import { buildSearchField } from '@/engines/ScanEngine.js';
import { countAccuracy } from '@/engines/MovingTargetEngine.js';
import { createScheduler, playTimeline } from '@/core/useScheduler.js';
import { bindSpeed } from '@/core/eyeSpeed.js';
import { useReducedMotion } from '@/core/useReducedMotion.js';

const props = defineProps({
  params: { type: Object, required: true }, // { rows, cols, targets, rowMs }
  seed: { type: Number, default: 0 },
  paused: Boolean,
  speed: { type: Number, default: 1 }, // pace factor, see core/eyeSpeed.js
});
const emit = defineEmits(['finished', 'progress', 'abort']);

const reduced = useReducedMotion();
const field = buildSearchField(props.seed, props.params);
const sched = createScheduler();
bindSpeed(props, sched);
const phase = ref('search');
const row = ref(0);
const answer = ref('');

onMounted(() => {
  const each = props.params.rowMs * (reduced.value ? 1.6 : 1);
  playTimeline(
    sched,
    field.cells.map(() => each),
    (i) => { row.value = i; emit('progress', (i / field.cells.length) * 0.9); },
    () => { phase.value = 'answer'; emit('progress', 0.9); },
  );
});
onBeforeUnmount(() => sched.clear());
watch(() => props.paused, (p) => (p ? sched.pause() : sched.resume()));

function submit() {
  const entered = Number.parseInt(answer.value, 10);
  emit('progress', 1);
  emit('finished', {
    target: field.target, count: field.count, entered: Number.isFinite(entered) ? entered : null,
    accuracy: countAccuracy(field.count, entered), rows: props.params.rows, cols: props.params.cols,
    rowMs: props.params.rowMs,
  });
}
</script>

<template>
  <div class="sf">
    <template v-if="phase === 'search'">
      <p class="sf__target" aria-hidden="true">{{ $t('search.target') }} <strong>{{ field.target }}</strong></p>
      <div class="sf__field" role="img" :aria-label="$t('search.stage', { letter: field.target })">
        <div
          v-for="(line, r) in field.cells" :key="r" class="sf__row" :class="{ 'sf__row--on': r === row }" aria-hidden="true"
        >
          <span v-for="(c, k) in line" :key="k" class="sf__cell">{{ c }}</span>
        </div>
      </div>
      <p class="muted">{{ $t('search.instruction', { letter: field.target }) }}</p>
    </template>
    <form v-else class="sf__ask stack" @submit.prevent="submit">
      <h2>{{ $t('search.ask', { letter: field.target }) }}</h2>
      <label class="sf__label">{{ $t('search.label') }}
        <input v-model="answer" type="number" min="0" inputmode="numeric" required autofocus>
      </label>
      <BaseButton type="submit">{{ $t('search.submit') }}</BaseButton>
    </form>
  </div>
</template>

<style scoped lang="scss">
.sf { display: grid; gap: var(--space-3); justify-items: center; }
.sf__target { margin: 0; font-size: 1.2rem; strong { font: 700 1.8rem var(--font-ui); } }
.sf__field { display: grid; gap: 2px; width: 100%; max-width: 44rem; padding: var(--space-2); border: 1px dashed var(--c-line); border-radius: var(--radius-lg); }
.sf__row { display: flex; justify-content: space-around; padding: 2px var(--space-2); border-radius: var(--radius-sm); border: 2px solid transparent; }
.sf__row--on { border-color: var(--c-accent); background: color-mix(in srgb, var(--c-accent) 14%, var(--c-surface)); }
.sf__cell { font: 700 clamp(1rem, 3.4vw, 1.6rem) / 1.5 var(--font-ui); width: 1.6em; text-align: center; }
.sf__ask { max-width: 24rem; margin-top: var(--space-8); }
.sf__label { display: grid; gap: var(--space-2); font-weight: 700; input { font: inherit; min-height: 48px; padding: 0 var(--space-3); border: 2px solid var(--c-control); border-radius: var(--radius-sm); background: var(--c-surface); color: var(--c-ink); } }
</style>
