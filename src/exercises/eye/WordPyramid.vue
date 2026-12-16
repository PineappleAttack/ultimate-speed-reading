<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue';
import { buildPyramid } from '@/engines/PyramidEngine.js';
import { createScheduler } from '@/core/useScheduler.js';
import { bindSpeed } from '@/core/eyeSpeed.js';

const props = defineProps({
  params: { type: Object, required: true }, // { blocks, rows, displayMs }
  seed: { type: Number, default: 0 },
  content: { type: Object, required: true }, // wordlists
  paused: Boolean,
  speed: { type: Number, default: 1 }, // pace factor, see core/eyeSpeed.js
});
const emit = defineEmits(['finished', 'progress', 'abort']);

const pool = props.content.levels.flat();
const blocks = buildPyramid(props.seed, pool, props.params);
const sched = createScheduler();
bindSpeed(props, sched);
const b = ref(0);
const phase = ref('show'); // show | ask
const stage = ref(null);
const width = ref(600);
let correct = 0;
const block = computed(() => blocks[b.value]);

const step = computed(() => Math.max(18, (width.value / 2 - 16 - 140) / Math.max(1, props.params.rows - 1)));
const rowStyle = (i) => ({ '--d': `${16 + i * step.value}px` });

function showBlock() {
  phase.value = 'show';
  sched.after(props.params.displayMs, () => { phase.value = 'ask'; });
}

function pick(word) {
  if (word === block.value.correct) correct += 1;
  emit('progress', (b.value + 1) / blocks.length);
  if (b.value + 1 >= blocks.length) {
    emit('finished', { accuracy: correct / blocks.length, correct, blocks: blocks.length, displayMs: props.params.displayMs });
    return;
  }
  b.value += 1;
  showBlock();
}

onMounted(() => {
  width.value = stage.value?.clientWidth ?? 600;
  showBlock();
});
onBeforeUnmount(() => sched.clear());
watch(() => props.paused, (p) => (p ? sched.pause() : sched.resume()));
</script>

<template>
  <div class="wp">
    <div ref="stage" class="wp__stage" :aria-label="$t('pyramid.stage')">
      <span v-if="phase === 'show'" class="wp__line" aria-hidden="true" />
      <template v-if="phase === 'show'">
        <div v-for="(r, i) in block.rows" :key="i" class="wp__row" :style="rowStyle(i)">
          <span class="wp__w wp__w--l">{{ r.left }}</span>
          <span class="wp__w wp__w--r">{{ r.right }}</span>
        </div>
      </template>
      <div v-else class="wp__ask stack">
        <h2>{{ $t(block.askSide === 'left' ? 'pyramid.askLeft' : 'pyramid.askRight', { n: block.askRow + 1 }) }}</h2>
        <div class="wp__choices">
          <button v-for="c in block.choices" :key="c" class="wp__opt" @click="pick(c)">{{ c }}</button>
        </div>
      </div>
    </div>
    <p v-if="phase === 'show'" class="muted">{{ $t('pyramid.instruction') }}</p>
    <p class="muted num">{{ $t('pyramid.block', { n: b + 1, total: blocks.length }) }}</p>
  </div>
</template>

<style scoped lang="scss">
.wp { display: grid; gap: var(--space-3); justify-items: center; }
.wp__stage { position: relative; width: 100%; min-height: 22rem; display: grid; align-content: center; gap: var(--space-4); }
.wp__line { position: absolute; top: 0; bottom: 0; left: 50%; border-left: 2px solid var(--c-accent); }
.wp__row { position: relative; height: 2.2rem; }
.wp__w { position: absolute; top: 0; font: 600 1.25rem / 2.2rem var(--font-read); white-space: nowrap; background: var(--c-paper); padding: 0 6px; }
.wp__w--l { right: calc(50% + var(--d)); text-align: right; }
.wp__w--r { left: calc(50% + var(--d)); }
.wp__ask { position: relative; justify-self: center; justify-items: center; text-align: center; background: var(--c-surface); padding: var(--space-6); border: 1px solid var(--c-line); border-radius: var(--radius-lg); box-shadow: var(--c-shadow); }
.wp__choices { display: grid; grid-template-columns: repeat(2, minmax(8rem, 1fr)); gap: var(--space-3); }
.wp__opt:hover { background: var(--c-paper); }
.wp__opt { min-height: 52px; padding: 0 var(--space-4); font: 600 1.1rem var(--font-read); border-radius: var(--radius-md); border: 2px solid var(--c-ink); background: var(--c-surface); color: var(--c-ink); cursor: pointer; }
</style>
