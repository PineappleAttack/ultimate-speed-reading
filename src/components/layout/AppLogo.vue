<script setup>
// The mark: an eye whose bright iris carries a forward chevron (eye training + speed). Tile, eye and
// edge come from theme tokens, so it follows light, dark, sepia and high contrast; the iris stays
// sunny yellow with navy ink in every theme. public/icon.svg is the fixed-colour copy for favicon and
// PWA; scripts/build-logo.mjs generates it. Alternative concepts live in docs/logo/.
defineProps({ size: { type: Number, default: 36 } });
</script>

<template>
  <svg class="logo" :width="size" :height="size" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
    <rect class="logo__tile" x="2" y="2" width="60" height="60" rx="15" />
    <path class="logo__eye" d="M6 32C16 18 48 18 58 32C48 46 16 46 6 32Z" />
    <circle class="logo__iris" cx="35" cy="32" r="11" />
    <path class="logo__chevron" d="M31.5 26l7 6-7 6" />
  </svg>
</template>

<style scoped lang="scss">
.logo { display: block; flex: none; }
.logo__tile { fill: var(--c-accent); stroke: var(--c-ink); stroke-width: 2; }
.logo__eye { fill: var(--c-accent-ink); }
.logo__iris { fill: #ffd43b; stroke: #1d2433; stroke-width: 3; }
.logo__chevron { fill: none; stroke: #1d2433; stroke-width: 4; stroke-linecap: round; stroke-linejoin: round; }
</style>
