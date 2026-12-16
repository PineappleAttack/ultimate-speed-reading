<script setup>
import { ref, reactive, watch } from 'vue';
import { createSchulte } from '@/engines/GridEngine.js';

const props = defineProps({
  params: { type: Object, required: true },
  seed: { type: Number, default: 0 },
  paused: Boolean,
});
const emit = defineEmits(['finished', 'progress', 'abort']);

const game = createSchulte(props.params.gridSize, props.seed);
const found = reactive(new Set());
const next = ref(1);
const errors = ref(0);
const flash = ref(0);
const total = props.params.gridSize ** 2;

let start = performance.now();
let pausedAt = 0;
let pausedTotal = 0;
watch(() => props.paused, (p) => {
  if (p) pausedAt = performance.now(); else pausedTotal += performance.now() - pausedAt;
});

function click(v) {
  if (props.paused) return;
  const r = game.click(v);
  if (r === 'ok') {
    found.add(v);
    next.value = game.next;
    emit('progress', found.size / total);
    if (game.done) {
      emit('finished', {
        timeMs: Math.round(performance.now() - start - pausedTotal),
        errors: game.errors,
        gridSize: props.params.gridSize,
        fixationSelfReported: true,
      });
    }
  } else if (r === 'wrong') {
    errors.value = game.errors;
    flash.value = v;
    setTimeout(() => { flash.value = 0; }, 350);
  }
}
start = performance.now();
</script>

<template>
  <div class="schulte">
    <p class="schulte__next num" aria-live="polite">{{ $t('e1.next', { n: next }) }}</p>
    <div class="schulte__grid" :style="{ '--n': params.gridSize }">
      <button
        v-for="v in game.cells" :key="v" class="cell num"
        :class="{ 'cell--found': found.has(v), 'cell--wrong': flash === v }"
        :aria-label="found.has(v) ? $t('e1.found', { n: v }) : String(v)"
        @click="click(v)"
      >
        {{ v }}<span v-if="found.has(v)" class="cell__tick" aria-hidden="true">✓</span>
      </button>
    </div>
    <p class="muted schulte__note">{{ $t('e1.fixation') }}</p>
    <p class="muted num">{{ $t('e1.errors', { n: errors }) }}</p>
  </div>
</template>

<style scoped lang="scss">
.schulte { display: grid; justify-items: center; gap: var(--space-3); }
.schulte__next { font-size: var(--fs-lg); font-weight: 700; margin: 0; }
.schulte__grid {
  display: grid; gap: var(--space-2);
  grid-template-columns: repeat(var(--n), 1fr);
  width: min(100%, 28rem);
}
.cell {
  aspect-ratio: 1; font: 700 clamp(1.4rem, 6vw, 2.2rem) / 1 var(--font-ui); position: relative;
  background: var(--c-surface); color: var(--c-ink); border: 2px solid var(--c-control); border-radius: var(--radius-md); cursor: pointer;
  &:not(.cell--found):hover { border-color: var(--c-ink); }
  &--found { background: var(--c-paper); color: var(--c-ink-soft); border-style: dashed; }
  &--wrong { border-color: var(--c-bad); animation: shake 0.3s; }
}
.cell__tick { position: absolute; top: 4px; right: 6px; font-size: var(--fs-sm); color: var(--c-good); }
.schulte__note { text-align: center; max-width: 36ch; }
@keyframes shake { 25% { transform: translateX(-4px); } 75% { transform: translateX(4px); } }
</style>
