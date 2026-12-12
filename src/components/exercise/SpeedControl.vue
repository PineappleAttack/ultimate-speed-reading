<script setup>
import { useKeyboard } from '@/core/useKeyboard.js';

const props = defineProps({ wpm: { type: Number, required: true }, disabled: Boolean });
const emit = defineEmits(['faster', 'slower']);

useKeyboard({
  ArrowUp: (e) => { if (!props.disabled) { e.preventDefault(); emit('faster'); } },
  ArrowDown: (e) => { if (!props.disabled) { e.preventDefault(); emit('slower'); } },
});
</script>

<template>
  <div class="speed" role="group" :aria-label="$t('speed.label')">
    <button type="button" class="speed__btn" :aria-label="$t('speed.slower')" @click="emit('slower')">−</button>
    <span class="speed__val num" role="status">{{ wpm }} {{ $t('speed.unit') }}</span>
    <button type="button" class="speed__btn" :aria-label="$t('speed.faster')" @click="emit('faster')">+</button>
    <span class="muted speed__hint">{{ $t('speed.hint') }}</span>
  </div>
</template>

<style scoped lang="scss">
.speed { display: flex; align-items: center; justify-content: center; gap: var(--space-3); flex-wrap: wrap; padding: var(--space-3) 0; }
.speed__btn { min-width: 44px; min-height: 44px; border-radius: 50%; border: 2px solid var(--c-ink); background: var(--c-surface); color: var(--c-ink); font: 700 1.3rem var(--font-ui); cursor: pointer; &:focus-visible { box-shadow: var(--focus); } }
.speed__val { min-width: 7rem; text-align: center; font-weight: 700; }
.speed__hint { font-size: 0.85rem; }
// Arrow keys mean nothing on a touch screen, and the room is better spent on the text.
@media (hover: none) { .speed__hint { display: none; } .speed { padding: var(--space-1) 0; } }
</style>
