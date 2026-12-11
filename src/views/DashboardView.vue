<script setup>
import { defineAsyncComponent, computed } from 'vue';
import BaseCard from '@/components/common/BaseCard.vue';
import { useProgressStore } from '@/stores/progress.js';
import { exercises } from '@/exercises/registry.js';

const TransferWpmChart = defineAsyncComponent(() => import('@/components/charts/TransferWpmChart.vue'));
const progress = useProgressStore();

const rows = computed(() => exercises.map((e) => {
  const list = progress.forExercise(e.id);
  return { e, count: list.length, last: list.at(-1)?.progressScore ?? null, best: list.length ? progress.best(e.id) : null };
}));
const recent = computed(() => [...progress.results].reverse().slice(0, 8));
const title = (id) => exercises.find((e) => e.id === id)?.titleKey;
</script>

<template>
  <main class="page stack">
    <h1>{{ $t('dashboard.title') }}</h1>
    <BaseCard>
      <h2>{{ $t('dashboard.transferTitle') }}</h2>
      <p v-if="progress.baselineRuns.length === 0" class="muted">{{ $t('dashboard.noBaseline') }}</p>
      <template v-else>
        <p class="num">
          <strong class="big">{{ progress.latestWpm }}</strong> WPM
          <span v-if="progress.wpmGain !== null" class="muted"> · {{ $t('home.gain', { n: Math.round(progress.wpmGain * 100) }) }}</span>
        </p>
        <TransferWpmChart :runs="progress.baselineRuns" :label="$t('dashboard.transferTitle')" />
        <p class="muted">{{ $t('dashboard.transferNote') }}</p>
      </template>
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
.tbl { width: 100%; border-collapse: collapse; th, td { text-align: left; padding: var(--space-2); border-bottom: 1px solid var(--c-line); } th[scope='row'] { font-weight: 400; } }
.list { list-style: none; margin: 0; padding: 0; li { display: grid; grid-template-columns: 9rem 1fr auto; gap: var(--space-3); padding: var(--space-2) 0; border-bottom: 1px solid var(--c-line); } }
</style>
