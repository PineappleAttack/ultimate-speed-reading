<script setup>
import { defineAsyncComponent, computed, ref } from 'vue';
import { RouterLink } from 'vue-router';
import BaseCard from '@/components/common/BaseCard.vue';
import { useProgressStore } from '@/stores/progress.js';
import { exercises } from '@/exercises/registry.js';
import { series, comprehensionSeries, activityByDay, longestStreak } from '@/core/progressStats.js';
import ComprehensionChart from '@/components/charts/ComprehensionChart.vue';
import ActivityChart from '@/components/charts/ActivityChart.vue';

const TransferWpmChart = defineAsyncComponent(() => import('@/components/charts/TransferWpmChart.vue'));
const ScoreHistoryChart = defineAsyncComponent(() => import('@/components/charts/ScoreHistoryChart.vue'));
const CategoryRadarChart = defineAsyncComponent(() => import('@/components/charts/CategoryRadarChart.vue'));

const progress = useProgressStore();
const selected = ref('reading-rsvp');

const rows = computed(() => exercises.map((e) => {
  const list = progress.forExercise(e.id);
  return { e, count: list.length, last: list.at(-1)?.progressScore ?? null, best: list.length ? progress.best(e.id) : null };
}));
const trainingWpm = computed(() => exercises
  .filter((e) => e.category === 'reading' && e.id !== 'reading-normal')
  .flatMap((e) => series(progress.results, e.id, (r) => (r.raw.comprehension >= 0.7 ? r.raw.trainingWpm : NaN)))
  .sort((a, b) => a.t - b.t));
const comprehension = computed(() => comprehensionSeries(progress.results, exercises));
const activity = computed(() => activityByDay(progress.results));
const bestStreak = computed(() => longestStreak(progress.results));
const history = computed(() => series(progress.results, selected.value, (r) => r.progressScore));
const hasAny = computed(() => progress.results.length > 0);
const recent = computed(() => [...progress.results].reverse().slice(0, 8));
const title = (id) => exercises.find((e) => e.id === id)?.titleKey;
</script>

<template>
  <main class="page stack">
    <h1>{{ $t('stats.title') }}</h1>
    <p class="links"><RouterLink to="/achievements">{{ $t('ach.toPage') }}</RouterLink></p>
    <BaseCard>
      <h2>{{ $t('dashboard.transferTitle') }}</h2>
      <p v-if="progress.baselineRuns.length === 0" class="muted">{{ $t('dashboard.noBaseline') }}</p>
      <template v-else>
        <p class="num"><strong class="big">{{ progress.latestWpm }}</strong> WPM</p>
        <TransferWpmChart :runs="progress.baselineRuns" :label="$t('dashboard.transferTitle')" />
        <p class="muted">{{ $t('dashboard.transferNote') }}</p>
      </template>
    </BaseCard>
    <div class="grid-auto">
      <BaseCard>
        <h2>{{ $t('stats.comprehensionTitle') }}</h2>
        <p v-if="comprehension.length === 0" class="muted">{{ $t('stats.empty') }}</p>
        <ComprehensionChart v-else :points="comprehension" :label="$t('stats.comprehensionTitle')" />
      </BaseCard>
      <BaseCard>
        <h2>{{ $t('stats.activityTitle') }}</h2>
        <dl class="streaks">
          <div><dt>{{ $t('stats.streakCurrent') }}</dt><dd class="num">{{ $t('stats.streakDays', { n: progress.streak }, progress.streak) }}</dd></div>
          <div><dt>{{ $t('stats.streakLongest') }}</dt><dd class="num">{{ $t('stats.streakDays', { n: bestStreak }, bestStreak) }}</dd></div>
        </dl>
        <p v-if="!hasAny" class="muted">{{ $t('stats.empty') }}</p>
        <ActivityChart v-else :days="activity" :label="$t('stats.activityTitle')" />
      </BaseCard>
    </div>
    <div class="grid-auto">
      <BaseCard>
        <h2>{{ $t('stats.trainingWpm') }}</h2>
        <p v-if="trainingWpm.length === 0" class="muted">{{ $t('stats.empty') }}</p>
        <ScoreHistoryChart v-else :points="trainingWpm" :label="$t('stats.trainingWpm')" />
      </BaseCard>
      <BaseCard>
        <h2>{{ $t('stats.radar') }}</h2>
        <CategoryRadarChart v-if="hasAny" :values="progress.categoryScores" />
        <p v-else class="muted">{{ $t('stats.empty') }}</p>
        <p class="muted">{{ $t('stats.radarNote') }}</p>
      </BaseCard>
    </div>
    <BaseCard class="stack">
      <h2>{{ $t('stats.history') }}</h2>
      <label class="field">{{ $t('dashboard.exercise') }}
        <select v-model="selected">
          <option v-for="e in exercises" :key="e.id" :value="e.id">{{ e.code }} · {{ $t(e.titleKey) }}</option>
        </select>
      </label>
      <p v-if="history.length === 0" class="muted">{{ $t('stats.empty') }}</p>
      <ScoreHistoryChart v-else :points="history" :label="$t('stats.history')" :max="100" />
    </BaseCard>
    <BaseCard>
      <h2>{{ $t('dashboard.perExercise') }}</h2>
      <div class="tbl-wrap"><table class="tbl">
        <thead><tr><th scope="col">{{ $t('dashboard.exercise') }}</th><th scope="col">{{ $t('dashboard.runs') }}</th><th scope="col">{{ $t('dashboard.last') }}</th><th scope="col">{{ $t('dashboard.best') }}</th></tr></thead>
        <tbody>
          <tr v-for="r in rows" :key="r.e.id">
            <th scope="row">{{ $t(r.e.titleKey) }}</th>
            <td class="num">{{ r.count }}</td><td class="num">{{ r.last ?? '–' }}</td><td class="num">{{ r.best ?? '–' }}</td>
          </tr>
        </tbody>
      </table></div>
    </BaseCard>
    <BaseCard v-if="recent.length">
      <h2>{{ $t('dashboard.recent') }}</h2>
      <ul class="list">
        <li v-for="r in recent" :key="r.id">
          <span>{{ new Date(r.timestamp).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }) }}</span>
          <span>{{ $t(title(r.exerciseId)) }}</span>
          <span class="num">{{ r.progressScore }}</span>
        </li>
      </ul>
    </BaseCard>
  </main>
</template>

<style scoped lang="scss">
.streaks { display: flex; gap: var(--space-5); margin: 0 0 var(--space-3); dt { color: var(--c-ink-soft); font-size: var(--fs-sm); } dd { margin: 0; font-weight: 700; font-size: 1.2rem; } }
.big { font: 700 2.4rem var(--font-ui); }
.field { display: grid; gap: var(--space-2); font-weight: 700; select { font: inherit; min-height: 44px; padding: 0 var(--space-3); border-radius: var(--radius-sm); background: var(--c-surface); color: var(--c-ink); border: 2px solid var(--c-control); } }
.tbl-wrap { overflow-x: auto; }
.tbl { width: 100%; border-collapse: collapse; th, td { text-align: left; padding: var(--space-2); border-bottom: 1px solid var(--c-line); } th[scope='row'] { font-weight: 400; } }
.list { list-style: none; margin: 0; padding: 0; li { display: grid; grid-template-columns: 9rem 1fr auto; gap: var(--space-3); padding: var(--space-2) 0; border-bottom: 1px solid var(--c-line); } }
</style>
