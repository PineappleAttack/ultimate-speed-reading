<script setup>
import { ref, onMounted, onBeforeUnmount, watch } from 'vue';
import { buildPlacements } from '@/engines/WorkingMemoryEngine.js';
import { createRandom } from '@/core/useRandom.js';
import { useSettingsStore } from '@/stores/settings.js';
import { createScheduler } from '@/core/useScheduler.js';

const props = defineProps({
  params: { type: Object, required: true }, // { rows, cols, objects, studyMs }
  seed: { type: Number, default: 0 },
  paused: Boolean,
});
const emit = defineEmits(['finished', 'progress', 'abort']);

const placed = buildPlacements(props.seed, props.params, useSettingsStore().language);
const asked = createRandom(props.seed ^ 0x51ed270b).shuffle(placed);
const sched = createScheduler();
const phase = ref('study');
const q = ref(0);
let correct = 0;
const cells = Array.from({ length: props.params.rows * props.params.cols }, (_, k) => k);
const nameAt = (k) => placed.find((p) => p.cell === k)?.name ?? '';

onMounted(() => {
  sched.after(props.params.studyMs, () => { phase.value = 'recall'; emit('progress', 0.3); });
});
onBeforeUnmount(() => sched.clear());
watch(() => props.paused, (p) => (p ? sched.pause() : sched.resume()));

function pick(k) {
  if (phase.value !== 'recall' || props.paused) return;
  if (k === asked[q.value].cell) correct += 1;
  q.value += 1;
  emit('progress', 0.3 + 0.7 * (q.value / asked.length));
  if (q.value >= asked.length) {
    emit('finished', { correct, total: asked.length, accuracy: correct / asked.length, studyMs: props.params.studyMs });
  }
}
</script>

<template>
  <div class="pm">
    <p v-if="phase === 'study'" class="muted" role="status">{{ $t('places.study') }}</p>
    <p v-else-if="q < asked.length" class="pm__ask" role="status">{{ $t('places.where', { name: asked[q].name }) }}</p>
    <div class="pm__grid" role="group" :aria-label="$t('places.stage')" :style="{ '--c': params.cols }">
      <template v-if="phase === 'study'">
        <div v-for="k in cells" :key="k" class="pm__cell pm__cell--word">{{ nameAt(k) }}</div>
      </template>
      <template v-else>
        <button
          v-for="k in cells" :key="k" class="pm__cell pm__cell--btn"
          :aria-label="$t('places.cell', { row: Math.floor(k / params.cols) + 1, col: (k % params.cols) + 1 })" @click="pick(k)"
        />
      </template>
    </div>
    <p v-if="phase === 'recall'" class="muted num">{{ Math.min(q + 1, asked.length) }} / {{ asked.length }}</p>
  </div>
</template>

<style scoped lang="scss">
.pm { display: grid; gap: var(--space-3); justify-items: center; }
.pm__ask { margin: 0; font: 700 1.6rem var(--font-read); }
.pm__grid { display: grid; grid-template-columns: repeat(var(--c), 1fr); gap: var(--space-2); width: min(100%, 36rem); }
.pm__cell { min-height: 4.4rem; display: grid; place-items: center; padding: var(--space-1); border: 2px solid var(--c-control); border-radius: var(--radius-sm); background: var(--c-surface); font: 700 clamp(0.85rem, 2.6vw, 1.15rem) var(--font-read); color: var(--c-ink); text-align: center; }
.pm__cell--btn { cursor: pointer; border-color: var(--c-ink); }
.pm__cell--btn:hover { background: color-mix(in srgb, var(--c-accent) 18%, var(--c-surface)); }
</style>
