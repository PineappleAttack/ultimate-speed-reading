<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue';
import { createClock } from '@/core/useClock.js';
import { bindSpeed } from '@/core/eyeSpeed.js';
import { useReducedMotion } from '@/core/useReducedMotion.js';
import { useSettingsStore } from '@/stores/settings.js';
import { cuesBetween, lastCue, cueChannels } from '@/engines/EyeCues.js';
import { playCue, canVibrate } from '@/core/eyeCues.js';
import { swingX, SHIFT_POINTS, shiftIndex, blinkPhase, nearFar, secondsLeft, edgeFade } from '@/engines/RelaxEngine.js';

/**
 * One component for the five relaxation breaks (palming, swinging, shifting, blinking, near and far).
 * Nothing here flashes: every movement is a slow, continuous glide or a calm change every few seconds.
 */
const props = defineProps({
  params: { type: Object, required: true }, // { mode, durationMs, ... }
  seed: { type: Number, default: 0 },
  paused: Boolean,
  speed: { type: Number, default: 1 }, // pace factor, see core/eyeSpeed.js
});
const emit = defineEmits(['finished', 'progress', 'abort']);

const reduced = useReducedMotion();
const settings = useSettingsStore();
const clock = createClock();
bindSpeed(props, clock);
const mode = props.params.mode;
const duration = props.params.durationMs;
// With reduced motion everything runs a bit slower and without gliding.
const slow = reduced.value ? 1.5 : 1;
const t = ref(0);
let raf = 0;
let done = false;
let prevT = -1;
const channels = computed(() => cueChannels(settings, { reducedMotion: reduced.value, canVibrate: canVibrate() }));

function cue(now) {
  const name = lastCue(cuesBetween(mode, props.params, slow, prevT, now));
  prevT = now;
  if (name) playCue(name, settings, { reducedMotion: reduced.value });
}

function frame() {
  raf = requestAnimationFrame(frame);
  if (clock.paused || done) return;
  t.value = clock.elapsed();
  cue(t.value);
  emit('progress', Math.min(1, t.value / duration));
  if (t.value >= duration) {
    done = true;
    cancelAnimationFrame(raf);
    emit('finished', { mode, durationMs: duration, cycles: cyclesDone() });
  }
}

function cyclesDone() {
  if (mode === 'swinging') return Math.round(duration / (props.params.periodMs * slow));
  if (mode === 'shifting') return Math.round(duration / (props.params.holdMs * slow));
  if (mode === 'blinking') return Math.round(duration / (props.params.cycleMs * slow));
  if (mode === 'nearfar') return Math.round(duration / (props.params.holdMs * slow) / 2);
  return 1;
}

onMounted(() => { clock.restart(); raf = requestAnimationFrame(frame); });
onBeforeUnmount(() => cancelAnimationFrame(raf));
watch(() => props.paused, (p) => (p ? clock.pause() : clock.resume()));

const left = computed(() => secondsLeft(t.value, duration));
const fade = computed(() => edgeFade(t.value, duration));
const swing = computed(() => swingX(t.value, props.params.periodMs * slow));
const shift = computed(() => SHIFT_POINTS[shiftIndex(t.value, props.params.holdMs * slow)]);
const blink = computed(() => blinkPhase(t.value, props.params.cycleMs * slow));
const nf = computed(() => nearFar(t.value, props.params.holdMs * slow));
const dotStyle = computed(() => {
  if (mode === 'swinging') return { left: `${50 + swing.value * 42}%`, top: '50%' };
  if (mode === 'shifting') return { left: `${50 + shift.value.x * 40}%`, top: `${50 + shift.value.y * 40}%` };
  return {};
});
const stageLabel = computed(() => `relax.stage.${mode}`);
const cueKey = computed(() => {
  if (mode === 'blinking') return `relax.blink.${blink.value.cue}`;
  if (mode === 'nearfar') return `relax.${nf.value.target}`;
  return '';
});
</script>

<template>
  <div class="rx" :class="`rx--${mode}`">
    <div v-if="mode === 'palming'" class="rx__dark" role="img" :aria-label="$t(stageLabel)" :style="{ opacity: fade }">
      <p class="rx__count num" aria-hidden="true">{{ left }}</p>
      <p class="rx__hint" aria-hidden="true">{{ $t('relax.palming.hint') }}</p>
    </div>
    <template v-else>
      <div class="rx__stage eye-stage" role="img" :aria-label="$t(stageLabel)">
        <span
          v-if="mode === 'swinging' || mode === 'shifting'"
          class="rx__dot" :class="{ 'rx__dot--glide': mode === 'shifting' && !reduced }" aria-hidden="true" :style="dotStyle"
        />
        <span
          v-else-if="mode === 'blinking'"
          class="rx__eye" aria-hidden="true" :style="{ '--closed': blink.closed }"
        ><span class="rx__iris" /></span>
        <span
          v-else
          class="rx__dot rx__dot--center" :class="[`rx__dot--${nf.target}`, { 'rx__dot--glide': !reduced }]" aria-hidden="true"
        />
      </div>
      <p v-if="cueKey" class="rx__cue" aria-hidden="true">{{ $t(cueKey) }}</p>
    </template>
    <p class="muted rx__cues" data-testid="cue-state">{{ $t('relax.cues.state', { sound: $t(channels.sound ? 'relax.cues.on' : 'relax.cues.off'), haptic: $t(channels.haptic ? 'relax.cues.on' : 'relax.cues.off') }) }}</p>
    <p class="muted rx__instr">{{ $t(`relax.instruction.${mode}`) }}</p>
  </div>
</template>

<style scoped lang="scss">
.rx { display: grid; gap: var(--space-3); justify-items: center; }
.rx__stage { position: relative; width: 100%; height: 45vh; min-height: 16rem; display: grid; place-items: center; border-radius: var(--radius-lg); overflow: hidden; }
.rx__dot { width: 2.2rem; height: 2.2rem; border-radius: 50%; background: var(--c-accent); box-shadow: 0 0 0 6px color-mix(in srgb, var(--c-accent) 22%, transparent); }
// A faint track shows where the swinging dot travels.
.rx--swinging .rx__stage::before { content: ''; position: absolute; left: 8%; right: 8%; top: 50%; border-top: 2px solid var(--c-line); }
.rx--shifting .rx__dot, .rx--swinging .rx__dot { position: absolute; transform: translate(-50%, -50%); }
.rx__dot--glide { transition: left 900ms ease-in-out, top 900ms ease-in-out, width 2s ease-in-out, height 2s ease-in-out; }
.rx__dot--center { width: 9rem; height: 9rem; }
.rx__dot--near { width: 9rem; height: 9rem; }
.rx__dot--far { width: 1.1rem; height: 1.1rem; }
// An eye-shaped lid that closes and opens slowly, never faster than about 0.7 s per direction.
.rx__eye { box-sizing: border-box; width: 10rem; height: calc(5.5rem * (1 - var(--closed))); min-height: 8px; display: grid; place-items: center; overflow: hidden; border: 4px solid var(--c-accent); border-radius: 50%; background: var(--c-surface); }
.rx__iris { flex: none; width: 3.4rem; height: 3.4rem; border-radius: 50%; background: radial-gradient(circle, color-mix(in srgb, var(--c-accent) 30%, #000) 0 32%, var(--c-accent) 34%); }
.rx__cue { font: 700 1.5rem var(--font-ui); margin: 0; min-height: 1.6em; }
.rx__cues { margin: 0; font-size: 0.9rem; }
.rx__instr { max-width: 36rem; text-align: center; }
// A calm, dark panel for palming. It fades in and out over 1.5 s, it never switches abruptly.
.rx__dark { width: 100%; min-height: 50vh; display: grid; place-content: center; justify-items: center; gap: var(--space-3); border-radius: var(--radius-lg); background: #000; color: #8a8a8a; }
.rx__count { font: 700 4.5rem / 1 var(--font-ui); margin: 0; }
.rx__hint { margin: 0; font-size: 1.1rem; max-width: 28rem; text-align: center; }
</style>
