<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue';
import { breathing } from '@/engines/MovingTargetEngine.js';
import { createClock } from '@/core/useClock.js';
import { bindSpeed } from '@/core/eyeSpeed.js';
import { useReducedMotion } from '@/core/useReducedMotion.js';

const props = defineProps({
  params: { type: Object, required: true }, // { durationMs, periodMs }
  seed: { type: Number, default: 0 },
  paused: Boolean,
  speed: { type: Number, default: 1 }, // pace factor, see core/eyeSpeed.js
});
const emit = defineEmits(['finished', 'progress', 'abort']);

const reduced = useReducedMotion();
const clock = createClock();
bindSpeed(props, clock);
const scale = ref(0.2);
const inhale = ref(true);
const period = props.params.periodMs * (reduced.value ? 1.5 : 1);
let raf = 0;
let done = false;

function frame() {
  raf = requestAnimationFrame(frame);
  if (clock.paused || done) return;
  const t = clock.elapsed();
  const pose = breathing(t, { periodMs: period });
  scale.value = pose.scale;
  inhale.value = (t % period) < period / 2;
  emit('progress', Math.min(1, t / props.params.durationMs));
  if (t >= props.params.durationMs) {
    done = true;
    cancelAnimationFrame(raf);
    emit('finished', { durationMs: props.params.durationMs, breaths: Math.round(props.params.durationMs / period) });
  }
}

onMounted(() => { clock.restart(); raf = requestAnimationFrame(frame); });
onBeforeUnmount(() => cancelAnimationFrame(raf));
watch(() => props.paused, (p) => (p ? clock.pause() : clock.resume()));
const label = computed(() => (inhale.value ? 'focus.in' : 'focus.out'));
</script>

<template>
  <div class="fs">
    <div class="fs__stage" role="img" :aria-label="$t('focus.stage')">
      <span class="fs__ring" aria-hidden="true" :style="{ transform: `scale(${scale})` }" />
      <span class="fs__core" aria-hidden="true" />
    </div>
    <p class="fs__label" aria-hidden="true">{{ $t(label) }}</p>
    <p class="muted">{{ $t('focus.instruction') }}</p>
  </div>
</template>

<style scoped lang="scss">
.fs { display: grid; gap: var(--space-3); justify-items: center; }
.fs__stage { position: relative; --size: min(20rem, 38vh, 58vw); width: var(--size); height: var(--size); margin: calc(var(--size) * 0.3) 0; display: grid; place-items: center; }
@media (min-width: 1024px) and (min-height: 760px) { .fs__stage { --size: min(26rem, 40vh, 40vw); } }
.fs__ring { position: absolute; width: 100%; height: 100%; border-radius: 50%; border: 6px solid var(--c-accent); will-change: transform; }
.fs__core { width: 14px; height: 14px; border-radius: 50%; background: var(--c-ink); }
.fs__label { font: 700 1.4rem var(--font-ui); margin: 0; min-height: 1.6em; }
</style>
