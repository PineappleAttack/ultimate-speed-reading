<script setup>
import { ref, reactive, onBeforeUnmount, watch } from 'vue';
import { createMemory } from '@/engines/GridEngine.js';
import { createScheduler } from '@/core/useScheduler.js';
import { createClock } from '@/core/useClock.js';

const props = defineProps({
  params: { type: Object, required: true }, // { rows, cols }
  seed: { type: Number, default: 0 },
  paused: Boolean,
});
const emit = defineEmits(['finished', 'progress', 'abort']);

const game = createMemory(props.params.rows, props.params.cols, props.seed);
const sched = createScheduler();
const clock = createClock();
const faceUp = reactive(new Set());
const moves = ref(0);
const status = ref('');

function flip(i) {
  if (props.paused) return;
  const r = game.flip(i);
  if (r.type === 'ignored') return;
  faceUp.add(i);
  moves.value = game.moves;
  if (r.type === 'match') {
    status.value = 'match';
    emit('progress', [...Array(game.cards.length).keys()].filter((k) => game.isMatched(k)).length / game.cards.length);
    if (game.done) {
      emit('finished', {
        moves: game.moves, optimum: game.optimum, ratio: game.moves / game.optimum,
        timeMs: Math.round(clock.elapsed()), rows: props.params.rows, cols: props.params.cols,
      });
    }
  } else if (r.type === 'miss') {
    status.value = 'miss';
    sched.after(900, () => {
      r.pair.forEach((k) => faceUp.delete(k));
      game.resolveMiss();
      status.value = '';
    });
  }
}
const isUp = (i) => faceUp.has(i) || game.isMatched(i);
const label = (i, t) => (isUp(i) ? `${t('memory.card', { n: i + 1 })}: ${game.cards[i]}` : `${t('memory.card', { n: i + 1 })}, ${t('memory.hidden')}`);

onBeforeUnmount(() => sched.clear());
watch(() => props.paused, (p) => { if (p) { sched.pause(); clock.pause(); } else { sched.resume(); clock.resume(); } });
</script>

<template>
  <div class="mp">
    <p class="num mp__info" role="status">
      {{ $t('memory.moves', { n: moves }) }}
      <span v-if="status === 'match'"> · {{ $t('memory.match') }}</span>
      <span v-else-if="status === 'miss'"> · {{ $t('memory.miss') }}</span>
    </p>
    <div class="mp__grid" :style="{ '--cols': params.cols }">
      <button
        v-for="(c, i) in game.cards" :key="i" class="card" :class="{ 'card--up': isUp(i), 'card--done': game.isMatched(i) }"
        :aria-label="label(i, $t)" :aria-pressed="isUp(i)" @click="flip(i)"
      >
        <span class="card__in">
          <span class="card__face card__face--back" aria-hidden="true" />
          <span class="card__face card__face--front" aria-hidden="true">{{ c }}</span>
        </span>
      </button>
    </div>
  </div>
</template>

<style scoped lang="scss">
.mp { display: grid; justify-items: center; gap: var(--space-3); }
.mp__info { margin: 0; min-height: 1.5em; font-weight: 700; }
.mp__grid { display: grid; gap: var(--space-2); grid-template-columns: repeat(var(--cols), 1fr); width: min(100%, calc(var(--cols) * 6rem)); }
.card { all: unset; box-sizing: border-box; aspect-ratio: 1; cursor: pointer; perspective: 600px; &:focus-visible { box-shadow: var(--focus); } }
.card__in { position: relative; display: block; width: 100%; height: 100%; transform-style: preserve-3d; transition: transform 0.35s; }
.card--up .card__in { transform: rotateY(180deg); }
.card__face { position: absolute; inset: 0; display: grid; place-items: center; border-radius: var(--radius-md); backface-visibility: hidden; border: 2px solid var(--c-ink); }
.card__face--back { background: repeating-linear-gradient(45deg, var(--c-surface), var(--c-surface) 6px, var(--c-line) 6px, var(--c-line) 8px); }
.card__face--front { background: var(--c-surface); transform: rotateY(180deg); font: 700 clamp(1.6rem, 6vw, 2.4rem) / 1 var(--font-ui); color: var(--c-ink); }
.card--done .card__face--front { border-style: dashed; color: var(--c-good); }
@media (prefers-reduced-motion: reduce) { .card__in { transition: none; } }
</style>
