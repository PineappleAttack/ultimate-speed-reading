<script setup>
import { RouterLink } from 'vue-router';
</script>

<template>
  <footer class="foot">
    <RouterLink to="/about">{{ $t('nav.about') }}</RouterLink>
    <RouterLink to="/privacy">{{ $t('nav.privacy') }}</RouterLink>
    <RouterLink to="/imprint">{{ $t('nav.imprint') }}</RouterLink>
  </footer>
</template>

<style scoped lang="scss">
.foot {
  max-width: 62rem; margin: 0 auto; padding: var(--space-6) var(--space-4);
  display: flex; gap: var(--space-4); flex-wrap: wrap; font-size: var(--fs-sm);
  a { color: var(--c-ink-soft); min-height: 44px; display: inline-flex; align-items: center; }
}
</style>
