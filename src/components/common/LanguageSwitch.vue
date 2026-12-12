<script setup>
import { useSettingsStore } from '@/stores/settings.js';

const s = useSettingsStore();
const languages = [
  { code: 'de', label: 'Deutsch' },
  { code: 'en', label: 'English' },
];
</script>

<template>
  <div class="lang-switch" role="group" :aria-label="$t('onboarding.language')">
    <button
      v-for="l in languages" :key="l.code" type="button" class="lang-switch__btn"
      :lang="l.code" :aria-pressed="s.language === l.code" @click="s.language = l.code"
    >
      {{ l.label }}
    </button>
  </div>
</template>

<style scoped lang="scss">
.lang-switch { display: flex; gap: var(--space-2); }
.lang-switch__btn {
  font: 700 var(--fs-md) / 1 var(--font-ui);
  min-height: 44px; min-width: 44px; padding: 0 var(--space-4);
  border: 2px solid var(--c-ink); border-radius: var(--radius-pill);
  background: transparent; color: var(--c-ink); cursor: pointer;
  &[aria-pressed='true'] { background: var(--c-accent); color: var(--c-accent-ink); border-color: var(--c-accent); }
}
</style>
