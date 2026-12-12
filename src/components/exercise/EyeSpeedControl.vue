<script setup>
import { computed } from 'vue';
import { EYE_SPEED_KEYS } from '@/core/eyeSpeed.js';

/**
 * Slow / normal / fast regulator for eye exercises. Native radio buttons, so the arrow keys,
 * focus and screen readers work without extra code. With reduced motion, "fast" is off.
 */
const props = defineProps({
  modelValue: { type: String, required: true },
  reducedMotion: Boolean,
  compact: Boolean,
  name: { type: String, default: 'eye-speed' },
});
const emit = defineEmits(['update:modelValue']);
const keys = computed(() => EYE_SPEED_KEYS);
const off = (k) => props.reducedMotion && k === 'fast';
</script>

<template>
  <fieldset class="es" :class="{ 'es--compact': compact }" data-testid="eye-speed">
    <legend class="es__legend">{{ $t('eyeSpeed.label') }}</legend>
    <div class="es__row">
      <label v-for="k in keys" :key="k" class="es__opt" :class="{ 'es__opt--on': modelValue === k, 'es__opt--off': off(k) }">
        <input
          type="radio" class="es__input" :name="name" :value="k" :checked="modelValue === k" :disabled="off(k)"
          @change="emit('update:modelValue', k)"
        >
        <span>{{ $t(`eyeSpeed.${k}`) }}</span>
      </label>
    </div>
    <p v-if="reducedMotion && !compact" class="muted es__note">{{ $t('eyeSpeed.reducedNote') }}</p>
    <p class="es__live" role="status">{{ $t('eyeSpeed.current', { speed: $t(`eyeSpeed.${modelValue}`) }) }}</p>
  </fieldset>
</template>

<style scoped lang="scss">
.es { border: 0; margin: 0; padding: 0; min-width: 0; }
.es__legend { padding: 0; font-weight: 700; margin-bottom: var(--space-2); }
.es__row { display: flex; gap: var(--space-2); flex-wrap: wrap; }
.es__opt {
  position: relative; display: inline-flex; align-items: center; justify-content: center; min-width: 5.5rem; min-height: 44px;
  padding: 0 var(--space-4); border: 2px solid var(--c-ink); border-radius: var(--radius-pill); background: var(--c-surface);
  color: var(--c-ink); font-weight: 700; cursor: pointer;
  &--on { background: var(--c-ink); color: var(--c-paper); }
  &--off { opacity: 0.45; cursor: not-allowed; }
  &:has(:focus-visible) { box-shadow: var(--focus); }
}
.es__input { position: absolute; opacity: 0; inset: 0; margin: 0; cursor: inherit; }
.es__note { margin: var(--space-2) 0 0; font-size: 0.9rem; }
// The text is for screen readers: the active choice is already visible, and a change is announced.
.es__live { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); margin: 0; }
.es--compact { display: flex; align-items: center; gap: var(--space-3); flex-wrap: wrap; justify-content: center; .es__legend { margin: 0; } .es__opt { min-width: 4.5rem; } }
</style>
