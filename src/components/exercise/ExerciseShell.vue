<script setup>
import { computed } from 'vue';
import BaseButton from '@/components/common/BaseButton.vue';
import BaseProgressBar from '@/components/common/BaseProgressBar.vue';

const props = defineProps({
  title: { type: String, default: '' },
  progress: { type: Number, default: 0 },
  elapsedMs: { type: Number, default: 0 },
  paused: Boolean,
  autoPaused: Boolean,
});
defineEmits(['pause', 'resume', 'abort']);

const clock = computed(() => {
  const s = Math.floor(props.elapsedMs / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
});
</script>

<template>
  <div class="shell">
    <div class="shell__bar">
      <p class="shell__title">{{ title }}</p>
      <p class="num shell__clock" aria-hidden="true">{{ clock }}</p>
      <BaseButton variant="ghost" @click="paused ? $emit('resume') : $emit('pause')">
        {{ paused ? $t('exercise.resume') : $t('exercise.pause') }}
      </BaseButton>
      <BaseButton variant="ghost" @click="$emit('abort')">{{ $t('exercise.abort') }}</BaseButton>
    </div>
    <BaseProgressBar :value="progress" :label="$t('exercise.progress')" />
    <div class="shell__stage">
      <slot />
      <div v-if="paused" class="shell__pause" role="dialog" :aria-label="$t('exercise.paused')">
        <h2>{{ $t('exercise.paused') }}</h2>
        <p v-if="autoPaused">{{ $t('exercise.autoPaused') }}</p>
        <div class="row">
          <BaseButton @click="$emit('resume')">{{ $t('exercise.resume') }}</BaseButton>
          <BaseButton variant="secondary" @click="$emit('abort')">{{ $t('exercise.abort') }}</BaseButton>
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
.shell__stage { position: relative; min-height: 60vh; margin-top: var(--space-4); }
.shell__pause {
  position: absolute; inset: 0; background: var(--c-paper); z-index: 5;
  display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: var(--space-3);
}
</style>
