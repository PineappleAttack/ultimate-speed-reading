<template>
  <section class="card"><slot /></section>
</template>

<style scoped lang="scss">
.card {
  background: var(--c-surface);
  border: 1px solid var(--c-line);
  border-radius: var(--radius-md);
  padding: var(--space-5);
  box-shadow: var(--c-shadow);
}
</style>
