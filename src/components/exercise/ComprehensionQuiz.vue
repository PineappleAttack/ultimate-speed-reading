<script setup>
import { ref, computed } from 'vue';
import BaseButton from '@/components/common/BaseButton.vue';
import BaseProgressBar from '@/components/common/BaseProgressBar.vue';

const props = defineProps({
  questions: { type: Array, required: true },
  /** Show one question at a time. */
  title: { type: String, default: '' },
});
const emit = defineEmits(['done']);

const index = ref(0);
const picked = ref(null);
const correct = ref(0);
const q = computed(() => props.questions[index.value]);
const letters = ['A', 'B', 'C', 'D'];

function choose(i) { if (picked.value === null) picked.value = i; }
function next() {
  if (picked.value === q.value.answer) correct.value += 1;
  picked.value = null;
  if (index.value + 1 >= props.questions.length) emit('done', { correct: correct.value, total: props.questions.length });
  else index.value += 1;
}
</script>

<template>
  <div class="quiz stack">
    <h2>{{ title || $t('quiz.title') }}</h2>
    <BaseProgressBar :value="index / questions.length" :label="$t('quiz.progress')" />
    <p class="muted num" aria-live="polite">{{ $t('quiz.question', { n: index + 1, total: questions.length }) }}</p>
    <h3 class="quiz__q">{{ q.q }}</h3>
    <ul class="quiz__opts" role="radiogroup" :aria-label="q.q">
      <li v-for="(o, i) in q.options" :key="i">
        <button
          class="opt" :class="{ 'opt--on': picked === i }" role="radio" :aria-checked="picked === i"
          @click="choose(i)"
        >
          <span class="opt__l" aria-hidden="true">{{ letters[i] }}</span>{{ o }}
        </button>
      </li>
    </ul>
    <BaseButton :disabled="picked === null" @click="next">
      {{ index + 1 >= questions.length ? $t('quiz.finish') : $t('quiz.next') }}
    </BaseButton>
  </div>
</template>

<style scoped lang="scss">
.quiz { max-width: 40rem; margin: 0 auto; }
.quiz__q { font-size: var(--fs-lg); max-width: 36ch; }
.quiz__opts { list-style: none; padding: 0; margin: 0; display: grid; gap: var(--space-2); }
.opt {
  all: unset; box-sizing: border-box; width: 100%; cursor: pointer; min-height: 48px;
  padding: var(--space-3) var(--space-4); display: flex; gap: var(--space-3); align-items: center;
  background: var(--c-surface); border: 2px solid var(--c-control); border-radius: var(--radius-md);
  &:focus-visible { box-shadow: var(--focus); }
  &--on { border-color: var(--c-accent); background: var(--c-paper); font-weight: 700; }
}
.opt__l { font-weight: 700; color: var(--c-accent); min-width: 1.2em; }
</style>
