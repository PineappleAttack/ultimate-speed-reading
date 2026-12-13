<script setup>
import { computed, nextTick, ref, watch } from 'vue';
import { useKeyboard } from '@/core/useKeyboard.js';
import BaseButton from '@/components/common/BaseButton.vue';
import BaseProgressBar from '@/components/common/BaseProgressBar.vue';

const props = defineProps({
  title: { type: String, default: '' },
  progress: { type: Number, default: 0 },
  elapsedMs: { type: Number, default: 0 },
  paused: Boolean,
  autoPaused: Boolean,
});
const emit = defineEmits(['pause', 'resume', 'abort']);

// Aborting throws the run away, so it needs a second, explicit step. The run is paused meanwhile.
const confirming = ref(false);
const keepBtn = ref(null);
watch(() => props.paused && confirming.value, async (c) => { if (c) { await nextTick(); keepBtn.value?.$el?.focus(); } });
const resumeBtn = ref(null);
// A pause dialog takes the focus, so Enter resumes and the exercise behind it is not reachable by Tab.
watch(() => props.paused && !confirming.value, async (c) => { if (c) { await nextTick(); resumeBtn.value?.$el?.focus(); } });
// Escape pauses a running exercise, closes the pause dialog and backs out of the abort question.
useKeyboard({
  Escape: () => {
    if (props.paused && confirming.value) keepGoing();
    else if (props.paused) emit('resume');
    else emit('pause');
  },
});
function askAbort() { if (!props.paused) emit('pause'); confirming.value = true; }
function keepGoing() { confirming.value = false; emit('resume'); }
function doAbort() { confirming.value = false; emit('abort'); }
watch(() => props.paused, (p) => { if (!p && confirming.value) confirming.value = false; });
// When a dialog closes, its focused button disappears; give the focus back to the bar instead of losing it.
const pauseBtn = ref(null);
watch(() => props.paused, async (p, was) => { if (was && !p) { await nextTick(); pauseBtn.value?.$el?.focus({ preventScroll: true }); } });

const clock = computed(() => {
  const s = Math.floor(props.elapsedMs / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
});
</script>

<template>
  <div class="shell">
    <div class="shell__bar">
      <p class="shell__title">{{ title }}</p>
      <p class="num shell__clock" role="timer" :aria-label="$t('exercise.clock')">{{ clock }}</p>
      <BaseButton ref="pauseBtn" variant="ghost" @click="paused ? $emit('resume') : $emit('pause')">
        {{ paused ? $t('exercise.resume') : $t('exercise.pause') }}
      </BaseButton>
      <BaseButton variant="danger" @click="askAbort">{{ $t('exercise.abort') }}</BaseButton>
    </div>
    <BaseProgressBar :value="progress" :label="$t('exercise.progress')" />
    <div v-if="$slots.tools" class="shell__tools"><slot name="tools" /></div>
    <div class="shell__stage">
      <slot />
      <div v-if="paused && confirming" class="shell__pause" role="alertdialog" :aria-label="$t('exercise.abortTitle')">
        <h2>{{ $t('exercise.abortTitle') }}</h2>
        <p>{{ $t('exercise.abortText') }}</p>
        <div class="row">
          <BaseButton ref="keepBtn" @click="keepGoing">{{ $t('exercise.abortKeep') }}</BaseButton>
          <BaseButton variant="danger" @click="doAbort">{{ $t('exercise.abortConfirm') }}</BaseButton>
        </div>
      </div>
      <div v-else-if="paused" class="shell__pause" role="dialog" :aria-label="$t('exercise.paused')">
        <h2>{{ $t('exercise.paused') }}</h2>
        <p v-if="autoPaused">{{ $t('exercise.autoPaused') }}</p>
        <div class="row">
          <BaseButton ref="resumeBtn" @click="$emit('resume')">{{ $t('exercise.resume') }}</BaseButton>
          <BaseButton variant="danger" @click="confirming = true">{{ $t('exercise.abort') }}</BaseButton>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.shell { max-width: 62rem; margin: 0 auto; padding: var(--space-4); }
.shell__bar { display: flex; align-items: center; gap: var(--space-3); margin-bottom: var(--space-2); }
.shell__title { flex: 1; margin: 0; font-weight: 700; }
.shell__clock { margin: 0; color: var(--c-ink-soft); }
.shell__tools { margin-top: var(--space-3); }
.shell__stage { position: relative; min-height: 60vh; margin-top: var(--space-4); }
.shell__pause {
  position: absolute; inset: 0; background: var(--c-paper); z-index: 5;
  display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: var(--space-3);
}
</style>
