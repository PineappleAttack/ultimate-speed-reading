<script setup>
defineProps({
  variant: { type: String, default: 'primary' }, // primary | secondary | ghost | danger
  type: { type: String, default: 'button' },
  disabled: Boolean,
});
</script>

<template>
  <button :type="type" class="btn" :class="`btn--${variant}`" :disabled="disabled">
    <slot />
  </button>
</template>

<style scoped lang="scss">
.btn {
  font: 700 var(--fs-md) / 1 var(--font-ui);
  min-height: 44px;
  min-width: 44px;
  padding: 0 var(--space-5);
  border-radius: var(--radius-pill);
  border: 2px solid transparent;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  transition: transform 0.08s ease;
  &:active:not(:disabled) { transform: translateY(1px); }
  &:disabled { opacity: 0.5; cursor: not-allowed; }
  &--primary { background: var(--c-accent); color: var(--c-accent-ink); }
  &--secondary { background: transparent; color: var(--c-ink); border-color: var(--c-ink); }
  &--danger { background: transparent; color: var(--c-bad); border-color: var(--c-bad); }
  &--ghost { background: transparent; color: var(--c-ink-soft); }
}
</style>
