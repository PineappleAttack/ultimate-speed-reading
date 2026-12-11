<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue';

const emit = defineEmits(['done']);
const n = ref(3);
let timer;
onMounted(() => {
  timer = setInterval(() => {
    n.value -= 1;
    if (n.value <= 0) { clearInterval(timer); emit('done'); }
  }, 800);
});
onBeforeUnmount(() => clearInterval(timer));
</script>

<template>
  <div class="count" role="status" aria-live="assertive">
    <span :key="n" class="count__n">{{ Math.max(n, 1) }}</span>
  </div>
</template>

<style scoped lang="scss">
.count { display: grid; place-items: center; min-height: 50vh; }
.count__n { font: 700 7rem / 1 var(--font-ui); color: var(--c-accent); animation: count-pop 0.5s ease-out; }
</style>
