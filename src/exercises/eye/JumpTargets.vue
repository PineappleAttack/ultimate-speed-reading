<script setup>
import { ref, onMounted, onBeforeUnmount, watch } from 'vue';
import { buildJumpTargets, judgeTap, summarizeTargets } from '@/engines/SweepEngine.js';
import { createScheduler } from '@/core/useScheduler.js';
import { bindSpeed } from '@/core/eyeSpeed.js';
import { useReducedMotion } from '@/core/useReducedMotion.js';

const props = defineProps({
  params: { type: Object, required: true }, // { targets, sizePx, limitMs }
  seed: { type: Number, default: 0 },
  paused: Boolean,
  speed: { type: Number, default: 1 }, // pace factor, see core/eyeSpeed.js
});
const emit = defineEmits(['finished', 'progress', 'abort']);

/** Blank pause between two targets, so the stage changes well under 3 times a second. */
const GAP_MS = 400;
/** A little slack for fingers on touch screens. */
const SLACK_PX = 4;

const reduced = useReducedMotion();
const targets = buildJumpTargets(props.seed, { targets: props.params.targets });
const sched = createScheduler();
bindSpeed(props, sched);
const stage = ref(null);
const i = ref(0);
const visible = ref(false);
const results = [];
let shownAt = 0;
let pausedAt = 0;
let cancelTimeout = null;

const now = () => performance.now();

function show() {
  visible.value = true;
  shownAt = now();
  const limit = props.params.limitMs * (reduced.value ? 1.4 : 1);
  cancelTimeout = sched.after(limit, () => record({ hit: false }));
}

function record(res) {
  if (!visible.value) return;
  cancelTimeout?.();
  visible.value = false;
  results.push(res);
  emit('progress', results.length / targets.length);
  if (results.length >= targets.length) {
    emit('finished', { ...summarizeTargets(results, targets.length), sizePx: props.params.sizePx, limitMs: props.params.limitMs });
    return;
  }
  i.value += 1;
  sched.after(GAP_MS, show);
}

function onPointer(e) {
  if (!visible.value || props.paused || !stage.value) return;
  const rect = stage.value.getBoundingClientRect();
  const t = targets[i.value];
  const dx = e.clientX - (rect.left + t.x * rect.width);
  const dy = e.clientY - (rect.top + t.y * rect.height);
  const { hit, precision } = judgeTap(dx, dy, props.params.sizePx / 2 + SLACK_PX);
  record({ hit, precision, ms: now() - shownAt });
}

/** Keyboard users reach the target with Tab and Enter; that counts as a centred hit. */
function onKey(e) {
  if (e.detail !== 0 || !visible.value || props.paused) return;
  record({ hit: true, precision: 1, ms: now() - shownAt });
}

onMounted(() => sched.after(800, show));
onBeforeUnmount(() => sched.clear());
watch(() => props.paused, (p) => {
  if (p) { pausedAt = now(); sched.pause(); } else { shownAt += now() - pausedAt; sched.resume(); }
});
</script>

<template>
  <div class="jt">
    <div ref="stage" class="jt__stage eye-stage" role="img" :aria-label="$t('jump.stage')" @pointerdown="onPointer">
      <button
        v-if="visible" class="jt__target" type="button" :aria-label="$t('jump.target')"
        :style="{ left: `${targets[i].x * 100}%`, top: `${targets[i].y * 100}%`, width: `${params.sizePx}px`, height: `${params.sizePx}px` }"
        @click="onKey"
      />
    </div>
    <p class="muted">{{ $t('jump.instruction') }}</p>
    <p class="muted num">{{ $t('flash.trial', { n: i + 1, total: targets.length }) }}</p>
  </div>
</template>

<style scoped lang="scss">
.jt { display: grid; gap: var(--space-3); justify-items: center; }
.jt__stage { position: relative; width: 100%; aspect-ratio: 16 / 10; max-height: 60vh; touch-action: manipulation; user-select: none; }
.jt__target {
  position: absolute; transform: translate(-50%, -50%); padding: 0; cursor: crosshair;
  border-radius: 50%; border: 3px solid var(--c-ink);
  background: radial-gradient(circle, var(--c-ink) 0 18%, var(--c-surface) 19% 100%);
}
.jt__target:focus-visible { border-radius: 50%; }
</style>
