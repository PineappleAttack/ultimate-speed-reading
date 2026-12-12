<script setup>
import { watch } from 'vue';
import { useRegisterSW } from 'virtual:pwa-register/vue';

// registerType is 'prompt': a new version waits until the person agrees, so a running exercise is never reloaded.
const { offlineReady, needRefresh, updateServiceWorker } = useRegisterSW();
// The "ready offline" note is only good news, so it goes away by itself. An update waits for an answer.
watch(offlineReady, (v) => { if (v) setTimeout(() => { offlineReady.value = false; }, 8000); });
const close = () => { offlineReady.value = false; needRefresh.value = false; };
</script>

<template>
  <div v-if="offlineReady || needRefresh" class="upd" role="status">
    <p>{{ needRefresh ? $t('pwa.update') : $t('pwa.offlineReady') }}</p>
    <div class="upd__row">
      <button v-if="needRefresh" type="button" class="upd__btn upd__btn--main" @click="updateServiceWorker(true)">{{ $t('pwa.reload') }}</button>
      <button type="button" class="upd__btn" @click="close">{{ $t('pwa.dismiss') }}</button>
    </div>
  </div>
</template>

<style scoped lang="scss">
.upd { position: fixed; z-index: 90; left: var(--space-4); right: var(--space-4); bottom: var(--space-4); max-width: 28rem; margin-inline: auto; background: var(--c-surface); border: 2px solid var(--c-ink); border-radius: var(--radius-md); box-shadow: var(--c-shadow); padding: var(--space-4); display: grid; gap: var(--space-3); p { margin: 0; font-weight: 700; } }
@media (max-width: 40rem) { .upd { bottom: calc(60px + env(safe-area-inset-bottom) + var(--space-3)); } }
.upd__row { display: flex; gap: var(--space-3); flex-wrap: wrap; }
.upd__btn { min-height: 44px; padding: 0 var(--space-5); border-radius: var(--radius-pill); border: 2px solid var(--c-ink); background: transparent; color: var(--c-ink); font: 700 1rem var(--font-ui); cursor: pointer; &:focus-visible { box-shadow: var(--focus); } &--main { background: var(--c-accent); border-color: var(--c-accent); color: var(--c-accent-ink); } }
</style>
