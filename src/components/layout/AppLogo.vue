<script setup>
// The mark: a page of text lines with the optimal recognition point (the sunny dot) and the two
// fixation ticks above and below it. Colours come from theme tokens, so it follows light, dark,
// sepia and high contrast. public/icon.svg is the fixed-colour copy for favicon and PWA.
defineProps({ size: { type: Number, default: 36 } });
</script>

<template>
  <svg class="logo" :width="size" :height="size" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
    <rect class="logo__tile" x="2" y="2" width="60" height="60" rx="15" />
    <path class="logo__line" d="M12 20h14M38 20h14M12 44h10M42 44h10" />
    <path class="logo__tick" d="M32 8v11M32 45v11" />
    <path class="logo__line logo__line--soft" d="M12 32h13M39 32h13" />
    <circle class="logo__dot" cx="32" cy="32" r="7" />
  </svg>
</template>

<style scoped lang="scss">
// Bright accent tile, text lines in the tile's ink colour, a sunny dot at the recognition point.
.logo { display: block; flex: none; }
.logo__tile { fill: var(--c-accent); stroke: var(--c-ink); stroke-width: 2; }
.logo__line, .logo__tick { fill: none; stroke: var(--c-accent-ink); stroke-width: 4; stroke-linecap: round; }
.logo__line--soft { opacity: 0.8; }
.logo__dot { fill: #ffd43b; stroke: var(--c-ink); stroke-width: 2.5; }
</style>
