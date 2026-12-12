<script setup>
import { ref } from 'vue';
import TimedReader from '@/components/exercise/TimedReader.vue';
import ComprehensionQuiz from '@/components/exercise/ComprehensionQuiz.vue';
import { countWords, lix } from '@/core/text.js';
import { rawWpm, standardWpm, transferWpm, effectiveWpm } from '@/core/wpm.js';

const props = defineProps({
  params: { type: Object, required: true },
  seed: { type: Number, default: 0 },
  content: { type: Object, required: true },
  paused: Boolean,
});
const emit = defineEmits(['finished', 'progress', 'abort']);

const phase = ref('read');
const readMs = ref(0);

function onStop(ms) {
  readMs.value = ms;
  phase.value = 'quiz';
  emit('progress', 0.5);
}

function onQuiz({ correct, total }) {
  const text = props.content.text;
  const chars = text.replace(/\s+/g, ' ').trim().length;
  const words = countWords(text);
  const textLix = lix(text);
  const transfer = transferWpm(chars, readMs.value, textLix);
  const comprehension = correct / total;
  emit('progress', 1);
  emit('finished', {
    timeMs: Math.round(readMs.value),
    words, chars, lix: Math.round(textLix * 10) / 10,
    correct, total, comprehension,
    rawWpm: Math.round(rawWpm(words, readMs.value)),
    standardWpm: Math.round(standardWpm(chars, readMs.value)),
    transferWpm: Math.round(transfer),
    effectiveWpm: Math.round(effectiveWpm(transfer, comprehension)),
  });
}
</script>

<template>
  <TimedReader v-if="phase === 'read'" :text="content.text" :lang="content.lang" :paused="paused" @stop="onStop" />
  <ComprehensionQuiz v-else :questions="content.questions" @done="onQuiz" />
</template>
