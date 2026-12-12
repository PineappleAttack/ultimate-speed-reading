<script setup>
import { ref, watch } from 'vue';
import BaseButton from '@/components/common/BaseButton.vue';

const props = defineProps({ text: { type: String, required: true }, paused: Boolean, lang: { type: String, default: 'de' } });
const emit = defineEmits(['stop']);

let startedAt = performance.now();
let pausedAt = 0;
let pausedTotal = 0;
const hint = ref(true);

watch(() => props.paused, (p) => {
  if (p) pausedAt = performance.now();
  else pausedTotal += performance.now() - pausedAt;
});

function stop() {
  emit('stop', performance.now() - startedAt - pausedTotal);
}
const paragraphs = () => props.text.split(/\n\s*\n/);
setTimeout(() => { hint.value = false; }, 6000);
startedAt = performance.now();
</script>

<template>
  <div class="tr">
    <article class="reading-text" :lang="lang">
      <p v-for="(p, i) in paragraphs()" :key="i">{{ p }}</p>
    </article>
    <div class="tr__foot">
      <p v-if="hint" class="muted" role="note">{{ $t('r1.hint') }}</p>
      <BaseButton @click="stop">{{ $t('r1.done') }}</BaseButton>
    </div>
  </div>
</template>

<style scoped lang="scss">
.tr { max-width: var(--reader-measure); margin: 0 auto; }
.tr__foot { position: sticky; bottom: 0; padding: var(--space-4) 0; background: linear-gradient(transparent, var(--c-paper) 30%); display: flex; gap: var(--space-4); align-items: center; flex-wrap: wrap; }
</style>
