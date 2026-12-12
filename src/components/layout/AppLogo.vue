<script setup>
// The mark: lines of text with one highlighted chunk being read ahead and an arrow for direction
// (reading + speed). Tile and lines come from the --c-brand theme tokens, so it follows light, dark,
// sepia and high contrast; the chunk stays sunny yellow with navy ink in every theme.
// public/icon.svg is the fixed-colour copy for favicon and PWA; scripts/build-logo.mjs generates it.
// Alternative concepts live in docs/logo/.
defineProps({ size: { type: Number, default: 36 } });
</script>

<template>
  <svg class="logo" :width="size" :height="size" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
    <rect class="logo__tile" x="2" y="2" width="60" height="60" rx="15" />
    <path class="logo__line" d="M12 18h28M12 46h20" />
    <rect class="logo__chunk" x="9" y="25" width="36" height="14" rx="7" />
    <path class="logo__arrow" d="M49 26l7 6-7 6" />
  </svg>
</template>

<style scoped lang="scss">
.logo { display: block; flex: none; }
.logo__tile { fill: var(--c-brand); stroke: var(--c-ink); stroke-width: 2; }
.logo__line, .logo__arrow { fill: none; stroke: var(--c-brand-ink); stroke-width: 5; stroke-linecap: round; stroke-linejoin: round; }
.logo__chunk { fill: #ffd43b; stroke: #1d2433; stroke-width: 2.5; }
</style>
