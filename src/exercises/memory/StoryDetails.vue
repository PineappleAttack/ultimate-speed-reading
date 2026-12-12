<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue';
import BaseButton from '@/components/common/BaseButton.vue';
import BaseProgressBar from '@/components/common/BaseProgressBar.vue';
import ComprehensionQuiz from '@/components/exercise/ComprehensionQuiz.vue';
import { createClock } from '@/core/useClock.js';

const props = defineProps({
  params: { type: Object, required: true }, // { readMs }
  seed: { type: Number, default: 0 },
  content: { type: Object, required: true }, // one story
  paused: Boolean,
});
const emit = defineEmits(['finished', 'progress', 'abort']);

const phase = ref('read');
const clock = createClock();
const left = ref(1);
const readMs = ref(0);
let timer = 0;

function toQuiz() {
  clearInterval(timer);
  readMs.value = Math.round(clock.elapsed());
  phase.value = 'quiz';
  emit('progress', 0.5);
}
onMounted(() => {
  clock.restart();
  timer = setInterval(() => {
    if (clock.paused) return;
    left.value = Math.max(0, 1 - clock.elapsed() / props.params.readMs);
    if (left.value <= 0) toQuiz();
  }, 200);
});
onBeforeUnmount(() => clearInterval(timer));
watch(() => props.paused, (p) => (p ? clock.pause() : clock.resume()));

const paragraphs = computed(() => props.content.text.split(/\n\s*\n/));
function onQuiz({ correct, total }) {
  emit('progress', 1);
  emit('finished', { correct, total, accuracy: correct / total, readMs: readMs.value, storyId: props.content.id });
}
</script>

<template>
  <div v-if="phase === 'read'" class="sd stack">
    <BaseProgressBar :value="1 - left" :label="$t('story.timeLeft')" />
    <article class="reading-text" :lang="content.lang || 'de'">
      <p v-for="(p, i) in paragraphs" :key="i">{{ p }}</p>
    </article>
    <BaseButton @click="toQuiz">{{ $t('story.done') }}</BaseButton>
  </div>
  <ComprehensionQuiz v-else :questions="content.questions" :title="$t('story.quizTitle')" @done="onQuiz" />
</template>

<style scoped lang="scss">
.sd { max-width: var(--reader-measure); margin: 0 auto; }
</style>
