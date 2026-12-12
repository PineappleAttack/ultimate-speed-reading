<script setup>
// A friendly pair of reading eyes with a smile. The pupils look to the right, the reading direction.
// Colours come from theme tokens, so it follows light, dark, sepia and high contrast.
// public/icon.svg is the fixed-colour copy for favicon and PWA.
defineProps({ size: { type: Number, default: 36 } });
</script>

<template>
  <svg class="logo" :width="size" :height="size" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
    <rect class="logo__tile" x="2" y="2" width="60" height="60" rx="26" />
    <circle class="logo__eye" cx="22" cy="26" r="9.5" />
    <circle class="logo__eye" cx="42" cy="26" r="9.5" />
    <circle class="logo__pupil" cx="25" cy="27" r="4.5" />
    <circle class="logo__pupil" cx="45" cy="27" r="4.5" />
    <circle class="logo__glint" cx="26.500" cy="25.500" r="1.4" />
    <circle class="logo__glint" cx="46.500" cy="25.500" r="1.4" />
    <path class="logo__smile" d="M21 43c3.5 5.5 18.5 5.5 22 0" />
  </svg>
</template>

<style scoped lang="scss">
.logo { display: block; flex: none; }
.logo__tile { fill: var(--c-accent); stroke: var(--c-ink); stroke-width: 2; }
.logo__eye { fill: var(--c-surface); stroke: var(--c-ink); stroke-width: 1.5; }
.logo__pupil { fill: var(--c-ink); }
.logo__glint { fill: var(--c-surface); }
.logo__smile { fill: none; stroke: var(--c-accent-ink); stroke-width: 4.5; stroke-linecap: round; }
</style>
