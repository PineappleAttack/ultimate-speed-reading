<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue';
import { useRouter, RouterLink } from 'vue-router';
import BaseCard from '@/components/common/BaseCard.vue';
import BaseButton from '@/components/common/BaseButton.vue';
import BaseProgressBar from '@/components/common/BaseProgressBar.vue';
import { getExercise } from '@/exercises/registry.js';
import { useSessionStore } from '@/stores/session.js';
import { useProgressStore } from '@/stores/progress.js';
import { MS_PER_MINUTE } from '@/core/time.js';

const BREAK_S = 15;
const router = useRouter();
const session = useSessionStore();
const progress = useProgressStore();

const left = ref(BREAK_S);
let timer = null;
const def = computed(() => (session.current ? getExercise(session.current.exerciseId) : null));
const minutes = computed(() => {
  const ids = new Set(session.state.resultIds);
  return Math.max(1, Math.round(progress.results.filter((r) => ids.has(r.id)).reduce((s, r) => s + r.durationMs, 0) / MS_PER_MINUTE));
});

function startTimer() {
  clearInterval(timer);
  left.value = session.state.index === 0 ? 0 : BREAK_S; // no pause before the first step
  if (left.value > 0) timer = setInterval(() => { if (left.value > 0) left.value -= 1; }, 1000);
}
onMounted(() => {
  if (!session.state.active) router.replace('/plan');
  else startTimer();
});
watch(() => session.state.index, startTimer);
onBeforeUnmount(() => clearInterval(timer));

const go = () => router.push({ path: `/exercise/${session.current.exerciseId}`, query: { session: '1' } });
function leave() { session.clear(); router.push('/'); }
</script>

<template>
  <main v-if="session.state.active" class="page stack session">
    <template v-if="!session.finished">
      <p><RouterLink class="back" to="/plan">← {{ $t('session.toPlan') }}</RouterLink></p>
      <BaseProgressBar :value="session.state.index / session.total" :label="$t('session.progress')" />
      <p class="muted num">{{ $t('session.step', { n: session.state.index + 1, total: session.total }) }} · {{ $t(`phase.${session.current.phase}`) }}</p>
      <BaseCard class="stack">
        <template v-if="left > 0">
          <p class="muted" role="status">{{ $t('session.break', { n: left }) }}</p>
          <p class="muted hint">{{ $t('session.breakWhy') }}</p>
        </template>
        <h1>{{ $t(def.titleKey) }}</h1>
        <p>{{ $t(def.instructionsKey) }}</p>
        <div class="row">
          <BaseButton @click="go">{{ left > 0 ? $t('session.skipBreak') : $t('session.begin') }}</BaseButton>
          <BaseButton variant="ghost" @click="session.skip()">{{ $t('session.skip') }}</BaseButton>
          <BaseButton variant="ghost" @click="leave">{{ $t('session.stop') }}</BaseButton>
        </div>
        <p class="muted hint">{{ $t('session.stopHint') }}</p>
      </BaseCard>
    </template>
    <BaseCard v-else class="stack">
      <h1>{{ $t('session.doneTitle') }}</h1>
      <p>{{ $t('session.doneText', { steps: session.state.resultIds.length, min: minutes }) }}</p>
      <p class="muted">{{ $t('result.eyeTip') }}</p>
      <div class="row">
        <BaseButton @click="leave">{{ $t('session.finish') }}</BaseButton>
        <BaseButton variant="secondary" @click="router.push('/statistics')">{{ $t('dashboard.toStatistics') }}</BaseButton>
      </div>
    </BaseCard>
  </main>
</template>

<style scoped lang="scss">
.session { max-width: 40rem; }
.back { min-height: 44px; display: inline-flex; align-items: center; }
.hint { margin: 0; font-size: var(--fs-sm); }
</style>
