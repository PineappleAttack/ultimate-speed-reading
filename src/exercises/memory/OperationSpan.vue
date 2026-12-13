<script setup>
import { ref, computed, onBeforeUnmount, onMounted, watch } from 'vue';
import BaseButton from '@/components/common/BaseButton.vue';
import { buildOperationSets, scoreSerialRecall } from '@/engines/WorkingMemoryEngine.js';
import { createScheduler } from '@/core/useScheduler.js';

const props = defineProps({
  params: { type: Object, required: true }, // { sizes, letterMs }
  seed: { type: Number, default: 0 },
  paused: Boolean,
});
const emit = defineEmits(['finished', 'progress', 'abort']);

const sets = buildOperationSets(props.seed, props.params.sizes);
const sched = createScheduler();
const setIdx = ref(0);
const itemIdx = ref(0);
const phase = ref('math'); // math | letter | recall
const typed = ref('');
let mathRight = 0;
let mathTotal = 0;
let recalled = 0;
let letters = 0;

const item = computed(() => sets[setIdx.value].items[itemIdx.value]);
const total = props.params.sizes.reduce((s, n) => s + n, 0);
let done = 0;

function judge(says) {
  if (phase.value !== 'math' || props.paused) return;
  mathTotal += 1;
  if (says === item.value.equation.correct) mathRight += 1;
  phase.value = 'letter';
  sched.after(props.params.letterMs, () => {
    done += 1;
    emit('progress', done / total * 0.95);
    if (itemIdx.value + 1 < sets[setIdx.value].items.length) { itemIdx.value += 1; phase.value = 'math'; }
    else { phase.value = 'recall'; typed.value = ''; }
  });
}

function submit() {
  const set = sets[setIdx.value];
  const s = scoreSerialRecall(set.items.map((x) => x.letter), typed.value);
  recalled += s.correct; letters += s.total;
  if (setIdx.value + 1 < sets.length) {
    setIdx.value += 1; itemIdx.value = 0; phase.value = 'math';
    return;
  }
  emit('progress', 1);
  emit('finished', {
    recallAccuracy: letters ? recalled / letters : 0, mathAccuracy: mathTotal ? mathRight / mathTotal : 0,
    recalled, letters, mathRight, mathTotal, sets: sets.length,
  });
}

onMounted(() => emit('progress', 0));
onBeforeUnmount(() => sched.clear());
watch(() => props.paused, (p) => (p ? sched.pause() : sched.resume()));
</script>

<template>
  <div class="os">
    <p class="muted num">{{ $t('opspan.set', { n: setIdx + 1, total: sets.length, size: sets[setIdx].items.length }) }}</p>
    <div v-if="phase === 'math'" class="os__card stack" role="group" :aria-label="$t('opspan.check')">
      <p class="os__eq" :aria-label="item.equation.text">{{ item.equation.text }}</p>
      <div class="row">
        <BaseButton @click="judge(true)">{{ $t('opspan.right') }}</BaseButton>
        <BaseButton variant="ghost" @click="judge(false)">{{ $t('opspan.wrong') }}</BaseButton>
      </div>
    </div>
    <div v-else-if="phase === 'letter'" class="os__card" role="status">
      <p class="muted">{{ $t('opspan.remember') }}</p>
      <p class="os__letter">{{ item.letter }}</p>
    </div>
    <form v-else class="os__card stack" @submit.prevent="submit">
      <h2>{{ $t('opspan.ask', { n: sets[setIdx].items.length }) }}</h2>
      <label class="os__label">{{ $t('opspan.label') }}
        <input v-model="typed" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" :maxlength="sets[setIdx].items.length * 2" required autofocus>
      </label>
      <BaseButton type="submit">{{ $t('opspan.submit') }}</BaseButton>
    </form>
  </div>
</template>

<style scoped lang="scss">
.os { display: grid; gap: var(--space-4); justify-items: center; }
.os__card { display: grid; gap: var(--space-4); justify-items: center; min-height: 14rem; align-content: center; width: min(100%, 26rem); text-align: center; }
.os__eq { font: 700 2.2rem / 1.2 var(--font-ui); margin: 0; }
.os__letter { font: 700 5rem / 1 var(--font-ui); margin: 0; }
.os__label { display: grid; gap: var(--space-2); font-weight: 700; text-align: left; width: 100%; input { font: 700 1.4rem var(--font-ui); letter-spacing: 0.2em; text-transform: uppercase; min-height: 48px; padding: 0 var(--space-3); border: 2px solid var(--c-control); border-radius: var(--radius-sm); background: var(--c-surface); color: var(--c-ink); } }
</style>
