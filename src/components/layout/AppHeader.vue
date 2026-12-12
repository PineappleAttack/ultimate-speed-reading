<script setup>
import { RouterLink } from 'vue-router';
import { useProgressStore } from '@/stores/progress.js';
import AppLogo from '@/components/layout/AppLogo.vue';

const progress = useProgressStore();

// Five primary destinations. On phones the same <nav> becomes a bottom tab bar (icons + labels),
// so it stays within thumb reach and never wraps. Settings is a gear in the header.
const ITEMS = [
  { to: '/', key: 'nav.home', icon: 'M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z' },
  { to: '/plan', key: 'nav.plan', icon: 'M5 4h14v16H5zM9 9h6M9 13h6M9 17h3' },
  { to: '/catalog', key: 'nav.catalog', icon: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z' },
  { to: '/helper', key: 'nav.helper', icon: 'M12 6c-2-1.5-5-2-8-1.5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5v-13C17 4 14 4.5 12 6zM12 6v13' },
  { to: '/statistics', key: 'nav.statistics', icon: 'M5 20V11M12 20V5M19 20v-7' },
];
</script>

<template>
  <header class="head">
    <div class="head__in">
      <p class="streak num" :title="$t('home.streakHint')">
        <span aria-hidden="true">●</span> {{ $t('home.streak', { n: progress.streak }, progress.streak) }}
      </p>
      <nav class="nav" :aria-label="$t('nav.label')">
        <RouterLink v-for="i in ITEMS" :key="i.to" :to="i.to">
          <svg class="nav__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path :d="i.icon" /></svg>
          <span>{{ $t(i.key) }}</span>
        </RouterLink>
      </nav>
      <RouterLink to="/settings" class="gear" :aria-label="$t('nav.settings')" :title="$t('nav.settings')">
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
          <circle cx="16" cy="7" r="2.2" /><circle cx="8" cy="17" r="2.2" />
        </svg>
      </RouterLink>
      <RouterLink to="/" class="brand" :aria-label="$t('nav.logoHome')">
        <span class="brand__name" aria-hidden="true">{{ $t('app.name') }}</span>
        <AppLogo :size="40" />
      </RouterLink>
    </div>
  </header>
</template>

<style scoped lang="scss">
.head { border-bottom: 1px solid var(--c-line); background: var(--c-surface); }
.head__in {
  max-width: 62rem; margin: 0 auto; padding: var(--space-2) var(--space-4);
  display: flex; align-items: center; gap: var(--space-3);
}
.streak { margin: 0; order: 1; color: var(--c-ink-soft); font-size: var(--fs-sm); span { color: var(--c-accent); } }
.nav { order: 2; display: flex; gap: var(--space-1); flex: 1; }
.nav a {
  color: var(--c-ink-soft); text-decoration: none; padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-pill); min-height: 44px; display: inline-flex; align-items: center; gap: var(--space-2);
  &.router-link-active, &.router-link-exact-active { color: var(--c-ink); background: var(--c-paper); font-weight: 700; }
}
.nav__icon, .gear svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.nav__icon { display: none; }
.gear {
  order: 3; display: inline-flex; align-items: center; justify-content: center; width: 44px; height: 44px;
  border-radius: var(--radius-pill); color: var(--c-ink-soft);
  &.router-link-active { color: var(--c-ink); background: var(--c-paper); }
}
.brand { order: 4; display: flex; align-items: center; gap: var(--space-2); color: var(--c-ink); text-decoration: none; font-weight: 700; border-radius: var(--radius-md); }
.brand__name { font-size: var(--fs-sm); line-height: 1.1; text-align: right; max-width: 6.5rem; }

// Phones: bottom tab bar instead of a wrapping top row.
@media (max-width: 40rem) {
  .head__in { justify-content: space-between; padding: var(--space-2) var(--space-3); }
  .streak { order: 1; flex: 1; }
  .gear { order: 2; }
  .brand { order: 3; }
  .brand__name { display: none; }
  .nav {
    position: fixed; inset: auto 0 0 0; z-index: 50; gap: 0; justify-content: space-around;
    background: var(--c-surface); border-top: 1px solid var(--c-line);
    padding: 0 var(--space-1) env(safe-area-inset-bottom);
  }
  .nav a {
    flex: 1; flex-direction: column; justify-content: center; gap: 2px; min-height: 56px; padding: var(--space-1);
    border-radius: var(--radius-md); font-size: var(--fs-xs); text-align: center;
  }
  .nav__icon { display: block; }
}
</style>
