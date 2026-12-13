<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue';
import BaseButton from '@/components/common/BaseButton.vue';
import { createSpanSession, digits } from '@/engines/SpanEngine.js';
import { createScheduler } from '@/core/useScheduler.js';
import { useKeyboard } from '@/core/useKeyboard.js';

const props = defineProps({
  params: { type: Object, required: true },
  seed: { type: Number, default: 0 },
  paused: Boolean,
});
const emit = defineEmits(['finished', 'progress', 'abort']);

const session = createSpanSession({ start: props.params.start, seed: props.seed, symbols: digits });
const sched = createScheduler();
const phase = ref('present'); // present | recall | feedback
const shown = ref('');
const entered = ref([]);
const feedback = ref(null);
const spanNow = ref(session.span);

function present() {
  phase.value = 'present';
  entered.value = [];
  feedback.value = null;
  spanNow.value = session.span;
  const seq = session.sequence;
  let t = sched.now() + 800;
  seq.forEach((d) => {
    sched.at(t, () => { shown.value = d; });
    sched.at(t + 700, () => { shown.value = ''; });
    t += 1000;
  });
  sched.at(t, () => { phase.value = 'recall'; });
}

function add(d) {
  if (phase.value !== 'recall' || props.paused) return;
  if (entered.value.length < session.sequence.length) entered.value.push(d);
}
const back = () => { if (phase.value === 'recall') entered.value.pop(); };
const complete = computed(() => entered.value.length === session.sequence.length);

function submit() {
  if (!complete.value || phase.value !== 'recall') return;
  const ok = session.submit(entered.value, props.params.backward);
  feedback.value = ok;
  phase.value = 'feedback';
  emit('progress', Math.min(0.95, session.trials / 12));
  sched.after(1100, () => {
    if (session.over) {
      emit('progress', 1);
      emit('finished', {
        maxSpan: session.best || props.params.start - 1,
        trials: session.trials, correctTrials: session.correctTrials,
        backward: props.params.backward,
      });
    } else present();
  });
}

useKeyboard({
  Backspace: back,
  Enter: submit,
  ...Object.fromEntries('123456789'.split('').map((d) => [d, () => add(d)])),
});

onMounted(present);
onBeforeUnmount(() => sched.clear());
watch(() => props.paused, (p) => (p ? sched.pause() : sched.resume()));
</script>

<template>
  <div class="span">
    <p class="muted num">{{ $t(params.backward ? 'm1.backward' : 'm1.forward') }} · {{ $t('m1.length', { n: spanNow }) }}</p>
    <div class="span__stage" aria-live="off">
      <span v-if="phase === 'present'" class="span__digit num" aria-hidden="true">{{ shown }}</span>
      <p v-else-if="phase === 'feedback'" class="span__fb" role="status">
        {{ feedback ? $t('m1.correct') : $t('m1.wrong') }}
        <template v-if="!feedback"> {{ $t('m1.was', { seq: (params.backward ? [...session.sequence].reverse() : session.sequence).join(' ') }) }}</template>
      </p>
      <p v-else class="span__entered num" role="status" :aria-label="$t('m1.entered')">
        {{ entered.join(' ') || '…' }}
      </p>
    </div>
    <p v-if="phase === 'present'" class="muted">{{ $t('m1.watch') }}</p>
    <p v-if="phase === 'recall'" class="muted">{{ $t(params.backward ? 'm1.typeBackward' : 'm1.typeForward') }}</p>
    <div class="pad" :class="{ 'pad--off': phase !== 'recall' }">
      <button v-for="d in 9" :key="d" class="pad__key num" :disabled="phase !== 'recall'" @click="add(String(d))">{{ d }}</button>
      <button class="pad__key" :disabled="phase !== 'recall'" :aria-label="$t('m1.delete')" @click="back">⌫</button>
      <span />
      <BaseButton :disabled="!complete || phase !== 'recall'" @click="submit">{{ $t('m1.submit') }}</BaseButton>
    </div>
  </div>
</template>

<style scoped lang="scss">
.span { display: grid; justify-items: center; gap: var(--space-3); }
.span__stage { min-height: 9rem; display: grid; place-items: center; }
.span__digit { font: 700 7rem / 1 var(--font-ui); }
.span__entered { font: 700 2.4rem / 1.2 var(--font-ui); letter-spacing: 0.2em; margin: 0; }
.span__fb { font-weight: 700; font-size: var(--fs-lg); text-align: center; }
.pad { display: grid; grid-template-columns: repeat(3, 4.5rem); gap: var(--space-2); justify-items: stretch; &--off { opacity: 0.5; } }
.pad__key {
  min-height: 56px; font: 700 1.4rem var(--font-ui); border-radius: var(--radius-md); cursor: pointer;
  background: var(--c-surface); color: var(--c-ink); border: 2px solid var(--c-control);
  &:disabled { cursor: default; }
}
</style>
