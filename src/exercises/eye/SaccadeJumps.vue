<script setup>
import { ref, onMounted, onBeforeUnmount, watch } from 'vue';
import BaseButton from '@/components/common/BaseButton.vue';
import { saccadeJumps, countVowels, countAccuracy } from '@/engines/MovingTargetEngine.js';
import { createScheduler, playTimeline } from '@/core/useScheduler.js';
import { bindSpeed } from '@/core/eyeSpeed.js';
import { useReducedMotion } from '@/core/useReducedMotion.js';

const props = defineProps({
  params: { type: Object, required: true }, // { jumps, intervalMs }
  seed: { type: Number, default: 0 },
  paused: Boolean,
  speed: { type: Number, default: 1 }, // pace factor, see core/eyeSpeed.js
});
const emit = defineEmits(['finished', 'progress', 'abort']);

const reduced = useReducedMotion();
const jumps = saccadeJumps(props.params.jumps, props.seed);
const vowels = countVowels(jumps);
const sched = createScheduler();
bindSpeed(props, sched);
const phase = ref('watch');
const idx = ref(0);
const answer = ref('');
const stage = ref(null);
const size = ref({ w: 600, h: 300 });

onMounted(() => {
  size.value = { w: stage.value.clientWidth, h: stage.value.clientHeight };
  const interval = props.params.intervalMs * (reduced.value ? 1.6 : 1);
  playTimeline(
    sched,
    jumps.map(() => interval),
    (i) => { idx.value = i; emit('progress', (i / jumps.length) * 0.9); },
    () => { phase.value = 'answer'; emit('progress', 0.9); },
  );
});
onBeforeUnmount(() => sched.clear());
watch(() => props.paused, (p) => (p ? sched.pause() : sched.resume()));

function submit() {
  const entered = Number.parseInt(answer.value, 10);
  emit('progress', 1);
  emit('finished', {
    vowels, entered: Number.isFinite(entered) ? entered : null, jumps: jumps.length,
    accuracy: countAccuracy(vowels, entered), intervalMs: props.params.intervalMs,
  });
}
</script>

<template>
  <div class="sj">
    <div v-if="phase === 'watch'" ref="stage" class="sj__stage" role="img" :aria-label="$t('saccade.stage')">
      <span class="sj__mid" aria-hidden="true" />
      <span
        class="sj__letter" aria-hidden="true"
        :style="{ transform: `translate3d(${jumps[idx].x * (size.w / 2 - 40)}px, ${jumps[idx].y * (size.h / 2 - 40)}px, 0)` }"
      >{{ jumps[idx].letter }}</span>
    </div>
    <form v-else class="sj__ask stack" @submit.prevent="submit">
      <h2>{{ $t('saccade.ask') }}</h2>
      <label class="sj__label">{{ $t('saccade.label') }}
        <input v-model="answer" type="number" min="0" inputmode="numeric" required autofocus>
      </label>
      <BaseButton type="submit">{{ $t('saccade.submit') }}</BaseButton>
    </form>
    <p v-if="phase === 'watch'" class="muted">{{ $t('saccade.instruction') }}</p>
  </div>
</template>

<style scoped lang="scss">
.sj { display: grid; gap: var(--space-3); justify-items: center; }
.sj__stage { position: relative; width: 100%; height: 45vh; min-height: 16rem; display: grid; place-items: center; border: 1px dashed var(--c-line); border-radius: var(--radius-lg); overflow: hidden; }
.sj__mid { position: absolute; top: 15%; bottom: 15%; left: 50%; border-left: 2px solid var(--c-control); }
.sj__letter { font: 700 3rem / 1 var(--font-ui); width: 4.5rem; height: 4.5rem; display: grid; place-items: center; border: 3px solid var(--c-ink); border-radius: 50%; background: var(--c-surface); will-change: transform; }
.sj__ask { max-width: 24rem; margin-top: var(--space-8); }
.sj__label { display: grid; gap: var(--space-2); font-weight: 700; input { font: inherit; min-height: 48px; padding: 0 var(--space-3); border: 2px solid var(--c-control); border-radius: var(--radius-sm); background: var(--c-surface); color: var(--c-ink); } }
</style>
