<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue';
import BaseButton from '@/components/common/BaseButton.vue';
import { lissajous, lemniscate, attentionEvents, scoreAttention } from '@/engines/MovingTargetEngine.js';
import { createClock } from '@/core/useClock.js';
import { bindSpeed } from '@/core/eyeSpeed.js';
import { useKeyboard } from '@/core/useKeyboard.js';
import { useReducedMotion } from '@/core/useReducedMotion.js';

const props = defineProps({
  params: { type: Object, required: true }, // { path, omega, durationMs, events, flipEveryMs? }
  seed: { type: Number, default: 0 },
  paused: Boolean,
  speed: { type: Number, default: 1 }, // pace factor, see core/eyeSpeed.js
});
const emit = defineEmits(['finished', 'progress', 'abort']);

const WINDOW = 1500;
const reduced = useReducedMotion();
const clock = createClock();
bindSpeed(props, clock);
const stage = ref(null);
const pos = ref({ x: 0, y: 0 });
const alert = ref(false);
const feedback = ref('');
const calm = computed(() => (reduced.value ? 0.6 : 1));
const events = attentionEvents(props.seed, props.params.durationMs, props.params.events);
const presses = [];
const hitIdx = new Set();
let raf = 0;
let done = false;
let size = { w: 600, h: 400 };

const pathFn = props.params.path === 'lemniscate' ? lemniscate : lissajous;

function frame() {
  raf = requestAnimationFrame(frame);
  if (clock.paused || done) return;
  const t = clock.elapsed();
  const pose = pathFn(t * calm.value, { omega: props.params.omega, flipEveryMs: props.params.flipEveryMs });
  pos.value = { x: pose.x * (size.w / 2 - 40), y: pose.y * (size.h / 2 - 40) };
  alert.value = events.some((e, i) => t >= e && t < e + WINDOW && !hitIdx.has(i));
  emit('progress', Math.min(1, t / props.params.durationMs));
  if (t >= props.params.durationMs) finish();
}

function press() {
  if (done || clock.paused) return;
  const t = clock.elapsed();
  presses.push(t);
  const i = events.findIndex((e, k) => !hitIdx.has(k) && t >= e && t < e + WINDOW);
  if (i >= 0) { hitIdx.add(i); feedback.value = 'hit'; } else feedback.value = 'miss';
  setTimeout(() => { feedback.value = ''; }, 500);
}

function finish() {
  done = true;
  cancelAnimationFrame(raf);
  const s = scoreAttention(events, presses, WINDOW);
  emit('finished', {
    hitRate: s.hitRate, hits: s.hits, events: s.total, falsePresses: s.falsePresses,
    path: props.params.path, omega: props.params.omega, slowed: reduced.value,
  });
}

let ro = null;
function measure() {
  if (!stage.value) return;
  size = { w: stage.value.clientWidth, h: stage.value.clientHeight };
}
onMounted(() => {
  measure();
  if (typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(measure); ro.observe(stage.value); }
  clock.restart();
  raf = requestAnimationFrame(frame);
});
onBeforeUnmount(() => { cancelAnimationFrame(raf); ro?.disconnect(); });
watch(() => props.paused, (p) => (p ? clock.pause() : clock.resume()));
useKeyboard({ ' ': (e) => { e.preventDefault(); press(); } });
</script>

<template>
  <div class="pt">
    <div ref="stage" class="pt__stage eye-stage">
      <div
        class="pt__dot" :class="{ 'pt__dot--alert': alert }"
        :style="{ transform: `translate3d(${pos.x}px, ${pos.y}px, 0)` }" aria-hidden="true"
      />
    </div>
    <p class="muted" role="note">{{ $t('pursuit.instruction') }}</p>
    <p class="pt__fb" role="status">{{ feedback ? $t(`pursuit.${feedback}`) : '' }}</p>
    <BaseButton class="pt__btn" @click="press">{{ $t('pursuit.press') }}</BaseButton>
  </div>
</template>

<style scoped lang="scss">
.pt { display: grid; gap: var(--space-3); justify-items: center; }
.pt__stage { position: relative; width: 100%; height: 52vh; min-height: 18rem; border-radius: var(--radius-lg); display: grid; place-items: center; overflow: hidden; }
.pt__dot {
  width: 28px; height: 28px; border-radius: 50%; background: var(--c-ink); box-shadow: 0 0 0 6px color-mix(in srgb, var(--c-ink) 22%, transparent); will-change: transform;
  &--alert { background: var(--c-bad); border-radius: 4px; outline: 4px solid var(--c-bad); outline-offset: 3px; }
}
.pt__fb { min-height: 1.5em; margin: 0; font-weight: 700; }
.pt__btn { min-width: 12rem; }
</style>
