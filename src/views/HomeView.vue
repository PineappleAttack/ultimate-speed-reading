<script setup>
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import BaseCard from '@/components/common/BaseCard.vue';
import { useProgressStore } from '@/stores/progress.js';
import { useSettingsStore } from '@/stores/settings.js';
import { exercises } from '@/exercises/registry.js';

const progress = useProgressStore();
const settings = useSettingsStore();

const suggestion = computed(() => {
  if (progress.weeklyTestDue) return exercises[0];
  const counts = (cat) => progress.results.filter((r) => exercises.find((e) => e.id === r.exerciseId)?.category === cat).length;
  return [...exercises].filter((e) => e.id !== 'reading-normal').sort((a, b) => counts(a.category) - counts(b.category))[0];
});
const goal = computed(() => Math.min(1, progress.todayMinutes / settings.dailyGoalMin));
</script>

<template>
  <main class="page stack">
    <h1>{{ $t('home.title') }}</h1>
    <BaseCard class="next">
      <p class="muted">{{ $t(progress.weeklyTestDue ? 'home.testDue' : 'home.recommended') }}</p>
      <h2>{{ $t(suggestion.titleKey) }}</h2>
      <p>{{ $t(suggestion.instructionsKey) }}</p>
      <RouterLink class="go" :to="`/exercise/${suggestion.id}`">{{ $t('home.start') }}</RouterLink>
    </BaseCard>
    <div class="grid-auto">
      <BaseCard>
        <p class="muted">{{ $t('home.today') }}</p>
        <p class="big num">{{ Math.round(progress.todayMinutes) }}<span class="muted"> / {{ settings.dailyGoalMin }} min</span></p>
        <div class="goal" role="progressbar" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="Math.round(goal * 100)" :aria-label="$t('home.dailyGoal')">
          <div :style="{ transform: `scaleX(${goal})` }" />
        </div>
      </BaseCard>
      <BaseCard>
        <p class="muted">{{ $t('home.baseline') }}</p>
        <p class="big num">{{ progress.baselineWpm ?? '–' }}<span v-if="progress.baselineWpm" class="muted"> WPM</span></p>
        <p v-if="progress.wpmGain !== null" class="num">{{ $t('home.gain', { n: Math.round(progress.wpmGain * 100) }) }}</p>
      </BaseCard>
    </div>
    <p v-if="!progress.persistent" class="warn" role="alert">{{ $t('storage.memoryBanner') }}</p>
  </main>
</template>

<style scoped lang="scss">
.next h2 { margin-bottom: var(--space-2); }
.go {
  display: inline-flex; align-items: center; min-height: 44px; padding: 0 var(--space-6);
  background: var(--c-accent); color: var(--c-accent-ink); border-radius: var(--radius-pill); font-weight: 700; text-decoration: none;
}
.big { font: 700 2.6rem / 1.1 var(--font-ui); margin: 0 0 var(--space-2); }
.goal { height: 8px; background: var(--c-line); border-radius: var(--radius-pill); overflow: hidden; div { height: 100%; background: var(--c-good); transform-origin: left; } }
.warn { color: var(--c-warn); font-weight: 700; }
</style>
