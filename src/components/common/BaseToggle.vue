<script setup>
defineProps({ modelValue: Boolean, label: { type: String, required: true } });
defineEmits(['update:modelValue']);
</script>

<template>
  <label class="toggle">
    <input type="checkbox" :checked="modelValue" @change="$emit('update:modelValue', $event.target.checked)">
    <span>{{ label }}</span>
  </label>
</template>

<style scoped lang="scss">
.toggle { display: flex; gap: var(--space-3); align-items: center; min-height: 44px; cursor: pointer; }
input { width: 22px; height: 22px; accent-color: var(--c-accent); }
</style>
