<script setup>
import { ref, onMounted, onBeforeUnmount, watch } from 'vue';
import BaseButton from '@/components/common/BaseButton.vue';
import { zigZagStops, sumDigits, sumAccuracy } from '@/engines/MovingTargetEngine.js';
import { createScheduler, playTimeline } from '@/core/useScheduler.js';
import { bindSpeed } from '@/core/eyeSpeed.js';
import { useReducedMotion } from '@/core/useReducedMotion.js';

const props = defineProps({
  params: { type: Object, required: true }, // { lines, passes, intervalMs }
  seed: { type: Number, default: 0 },
  paused: Boolean,
  speed: { type: Number, default: 1 }, // pace factor, see core/eyeSpeed.js
});
const emit = defineEmits(['finished', 'progress', 'abort']);

const reduced = useReducedMotion();
const stops = zigZagStops(props.params.lines, props.params.passes, props.seed);
const total = sumDigits(stops);
const sched = createScheduler();
bindSpeed(props, sched);
const phase = ref('watch');
const idx = ref(0);
const answer = ref('');
const stage = ref(null);
const size = ref({ w: 600, h: 300 });
const guides = Array.from({ length: props.params.lines }, (_, l) => (props.params.lines === 1 ? 0 : -0.8 + (1.6 * l) / (props.params.lines - 1)));

onMounted(() => {
  size.value = { w: stage.value.clientWidth, h: stage.value.clientHeight };
  const interval = props.params.intervalMs * (reduced.value ? 1.6 : 1);
  playTimeline(
    sched,
    stops.map(() => interval),
    (i) => { idx.value = i; emit('progress', (i / stops.length) * 0.9); },
    () => { phase.value = 'answer'; emit('progress', 0.9); },
  );
});
onBeforeUnmount(() => sched.clear());
watch(() => props.paused, (p) => (p ? sched.pause() : sched.resume()));

const px = (v, axis) => v * ((axis === 'x' ? size.value.w : size.value.h) / 2 - 40);

function submit() {
  const entered = Number.parseInt(answer.value, 10);
  emit('progress', 1);
  emit('finished', {
    sum: total, entered: Number.isFinite(entered) ? entered : null, stops: stops.length,
    accuracy: sumAccuracy(total, entered), intervalMs: props.params.intervalMs,
  });
}
</script>

<template>
  <div class="zz">
    <div v-if="phase === 'watch'" ref="stage" class="zz__stage" role="img" :aria-label="$t('zigzag.stage')">
      <span v-for="(g, i) in guides" :key="i" class="zz__line" aria-hidden="true" :style="{ top: `calc(50% + ${px(g, 'y')}px)` }" />
      <span
        class="zz__dot" aria-hidden="true"
        :style="{ transform: `translate3d(${px(stops[idx].x, 'x')}px, ${px(stops[idx].y, 'y')}px, 0)` }"
      >{{ stops[idx].digit }}</span>
    </div>
    <form v-else class="zz__ask stack" @submit.prevent="submit">
      <h2>{{ $t('zigzag.ask') }}</h2>
      <label class="zz__label">{{ $t('zigzag.label') }}
        <input v-model="answer" type="number" min="0" inputmode="numeric" required autofocus>
      </label>
      <BaseButton type="submit">{{ $t('zigzag.submit') }}</BaseButton>
    </form>
    <p v-if="phase === 'watch'" class="muted">{{ $t('zigzag.instruction') }}</p>
  </div>
</template>

<style scoped lang="scss">
.zz { display: grid; gap: var(--space-3); justify-items: center; }
.zz__stage { position: relative; width: 100%; height: 50vh; min-height: 18rem; display: grid; place-items: center; border: 1px dashed var(--c-line); border-radius: var(--radius-lg); overflow: hidden; }
.zz__line { position: absolute; left: 6%; right: 6%; border-top: 2px solid var(--c-control); }
.zz__dot { position: relative; font: 700 1.9rem / 1 var(--font-ui); width: 3.4rem; height: 3.4rem; display: grid; place-items: center; border: 3px solid var(--c-ink); border-radius: 50%; background: var(--c-surface); will-change: transform; }
.zz__ask { max-width: 24rem; margin-top: var(--space-8); }
.zz__label { display: grid; gap: var(--space-2); font-weight: 700; input { font: inherit; min-height: 48px; padding: 0 var(--space-3); border: 2px solid var(--c-control); border-radius: var(--radius-sm); background: var(--c-surface); color: var(--c-ink); } }
</style>
