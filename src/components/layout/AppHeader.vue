<script setup>
import { RouterLink } from 'vue-router';
import { useProgressStore } from '@/stores/progress.js';

const progress = useProgressStore();
</script>

<template>
  <header class="head">
    <div class="head__in">
      <RouterLink to="/" class="brand" :aria-label="$t('app.name')">
        <svg class="brand__mark" viewBox="0 0 64 64" aria-hidden="true">
          <path d="M32 6v14M32 44v14" stroke="currentColor" stroke-width="5" stroke-linecap="round" />
          <circle cx="32" cy="32" r="8" class="brand__dot" />
        </svg>
        <span class="brand__name">{{ $t('app.name') }}</span>
      </RouterLink>
      <nav class="nav" :aria-label="$t('nav.label')">
        <RouterLink to="/">{{ $t('nav.home') }}</RouterLink>
        <RouterLink to="/plan">{{ $t('nav.plan') }}</RouterLink>
        <RouterLink to="/dashboard">{{ $t('nav.dashboard') }}</RouterLink>
        <RouterLink to="/statistics">{{ $t('nav.statistics') }}</RouterLink>
        <RouterLink to="/catalog">{{ $t('nav.catalog') }}</RouterLink>
        <RouterLink to="/helper">{{ $t('nav.helper') }}</RouterLink>
        <RouterLink to="/settings">{{ $t('nav.settings') }}</RouterLink>
      </nav>
      <p class="streak num" :title="$t('home.streakHint')">
        <span aria-hidden="true">●</span> {{ $t('home.streak', { n: progress.streak }, progress.streak) }}
      </p>
    </div>
  </header>
</template>

<style scoped lang="scss">
.head { border-bottom: 1px solid var(--c-line); background: var(--c-surface); }
.head__in {
  max-width: 62rem; margin: 0 auto; padding: var(--space-3) var(--space-4);
  display: flex; align-items: center; gap: var(--space-4); flex-wrap: wrap;
}
.brand { display: flex; align-items: center; gap: var(--space-2); color: var(--c-ink); text-decoration: none; font-weight: 700; }
.brand__mark { width: 28px; height: 28px; color: var(--c-ink); }
.brand__dot { fill: var(--c-accent); }
.nav { display: flex; gap: var(--space-1); flex: 1; flex-wrap: wrap; }
.nav a {
  color: var(--c-ink-soft); text-decoration: none; padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-pill); min-height: 44px; display: inline-flex; align-items: center;
  &.router-link-active { color: var(--c-ink); background: var(--c-paper); font-weight: 700; }
}
.streak { margin: 0; color: var(--c-ink-soft); font-size: var(--fs-sm); span { color: var(--c-accent); } }
</style>
