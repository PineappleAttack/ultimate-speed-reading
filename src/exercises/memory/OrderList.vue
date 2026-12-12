<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue';
import BaseButton from '@/components/common/BaseButton.vue';
import { buildOrderList, scoreOrder } from '@/engines/WorkingMemoryEngine.js';
import { useSettingsStore } from '@/stores/settings.js';
import { createScheduler, playTimeline } from '@/core/useScheduler.js';

const props = defineProps({
  params: { type: Object, required: true }, // { count, showMs }
  seed: { type: Number, default: 0 },
  paused: Boolean,
});
const emit = defineEmits(['finished', 'progress', 'abort']);

const { words, shuffled } = buildOrderList(props.seed, props.params.count, useSettingsStore().language);
const sched = createScheduler();
const phase = ref('study');
const idx = ref(0);
const chosen = ref([]);

onMounted(() => {
  playTimeline(
    sched,
    words.map(() => props.params.showMs),
    (i) => { idx.value = i; emit('progress', (i / words.length) * 0.8); },
    () => { phase.value = 'order'; emit('progress', 0.8); },
  );
});
onBeforeUnmount(() => sched.clear());
watch(() => props.paused, (p) => (p ? sched.pause() : sched.resume()));

const left = computed(() => shuffled.filter((w) => !chosen.value.includes(w)));
const take = (w) => { chosen.value = [...chosen.value, w]; };
const undo = () => { chosen.value = chosen.value.slice(0, -1); };

function submit() {
  const s = scoreOrder(words, chosen.value);
  emit('progress', 1);
  emit('finished', { ...s, count: words.length, showMs: props.params.showMs });
}
</script>

<template>
  <div class="ol">
    <div v-if="phase === 'study'" class="ol__stage" role="status">
      <p class="ol__word">{{ words[idx] }}</p>
      <p class="muted num">{{ idx + 1 }} / {{ words.length }}</p>
    </div>
    <div v-else class="ol__form stack">
      <h2>{{ $t('order.ask') }}</h2>
      <ol class="ol__chosen" :aria-label="$t('order.yours')">
        <li v-for="w in chosen" :key="w">{{ w }}</li>
      </ol>
      <div class="ol__choices" role="group" :aria-label="$t('order.left')">
        <button v-for="w in left" :key="w" class="ol__btn" @click="take(w)">{{ w }}</button>
      </div>
      <div class="row">
        <BaseButton variant="ghost" :disabled="!chosen.length" @click="undo">{{ $t('order.undo') }}</BaseButton>
        <BaseButton :disabled="left.length > 0" @click="submit">{{ $t('order.submit') }}</BaseButton>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.ol { display: grid; justify-items: center; }
.ol__stage { display: grid; place-items: center; min-height: 50vh; text-align: center; }
.ol__word { font: 700 clamp(2.2rem, 8vw, 4rem) / 1.2 var(--font-read); margin: 0; }
.ol__form { width: min(100%, 32rem); }
.ol__chosen { margin: 0; padding-left: 1.6rem; min-height: 2rem; font: 700 1.1rem var(--font-read); }
.ol__choices { display: flex; flex-wrap: wrap; gap: var(--space-2); }
.ol__btn { min-height: 48px; padding: 0 var(--space-4); font: 700 1.1rem var(--font-read); border: 2px solid var(--c-ink); border-radius: var(--radius-md); background: var(--c-surface); color: var(--c-ink); cursor: pointer; }
</style>
