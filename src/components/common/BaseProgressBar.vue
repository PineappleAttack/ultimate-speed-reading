<script setup>
import { clamp } from '@/core/scoring.js';
defineProps({ value: { type: Number, default: 0 }, label: { type: String, default: '' } });
</script>

<template>
  <div class="bar" role="progressbar" :aria-label="label" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="Math.round(value * 100)">
    <div class="bar__fill" :style="{ transform: `scaleX(${clamp(0, 1, value)})` }" />
  </div>
</template>

<style scoped lang="scss">
.bar { height: 6px; background: var(--c-line); border-radius: var(--radius-pill); overflow: hidden; }
.bar__fill { height: 100%; background: var(--c-accent); transform-origin: left; transition: transform 0.2s linear; }
</style>
