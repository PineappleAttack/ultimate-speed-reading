<script setup>
import { defineAsyncComponent, computed, ref } from 'vue';
import BaseCard from '@/components/common/BaseCard.vue';
import { useProgressStore } from '@/stores/progress.js';
import { exercises } from '@/exercises/registry.js';
import { series } from '@/core/progressStats.js';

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
const history = computed(() => series(progress.results, selected.value, (r) => r.progressScore));
const hasAny = computed(() => progress.results.length > 0);
const recent = computed(() => [...progress.results].reverse().slice(0, 8));
const title = (id) => exercises.find((e) => e.id === id)?.titleKey;
</script>

<template>
  <main class="page stack">
    <h1>{{ $t('stats.title') }}</h1>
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
      <table class="tbl">
        <thead><tr><th scope="col">{{ $t('dashboard.exercise') }}</th><th scope="col">{{ $t('dashboard.runs') }}</th><th scope="col">{{ $t('dashboard.last') }}</th><th scope="col">{{ $t('dashboard.best') }}</th></tr></thead>
        <tbody>
          <tr v-for="r in rows" :key="r.e.id">
            <th scope="row">{{ $t(r.e.titleKey) }}</th>
            <td class="num">{{ r.count }}</td><td class="num">{{ r.last ?? '–' }}</td><td class="num">{{ r.best ?? '–' }}</td>
          </tr>
        </tbody>
      </table>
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
.big { font: 700 2.4rem var(--font-ui); }
.field { display: grid; gap: var(--space-2); font-weight: 700; select { font: inherit; min-height: 44px; padding: 0 var(--space-3); border-radius: var(--radius-sm); background: var(--c-surface); color: var(--c-ink); border: 2px solid var(--c-line); } }
.tbl { width: 100%; border-collapse: collapse; th, td { text-align: left; padding: var(--space-2); border-bottom: 1px solid var(--c-line); } th[scope='row'] { font-weight: 400; } }
.list { list-style: none; margin: 0; padding: 0; li { display: grid; grid-template-columns: 9rem 1fr auto; gap: var(--space-3); padding: var(--space-2) 0; border-bottom: 1px solid var(--c-line); } }
</style>
