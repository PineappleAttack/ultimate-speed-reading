<script setup>
import { RouterLink } from 'vue-router';
import BaseCard from '@/components/common/BaseCard.vue';
import BackupReminder from '@/components/common/BackupReminder.vue';
import DailyGoalRing from '@/components/common/DailyGoalRing.vue';
import { useProgressStore } from '@/stores/progress.js';
import { useSettingsStore } from '@/stores/settings.js';

const progress = useProgressStore();
const settings = useSettingsStore();
</script>

<template>
  <main class="page stack">
    <h1>{{ $t('dashboard.title') }}</h1>
    <BackupReminder />
    <div class="grid-auto">
      <BaseCard class="tile">
        <DailyGoalRing :fraction="progress.goalProgress" :minutes="progress.todayMinutes" :goal="settings.dailyGoalMin" :label="$t('home.dailyGoal')" />
        <p class="muted">{{ $t('home.dailyGoal') }}</p>
      </BaseCard>
      <BaseCard class="tile">
        <p class="big num">{{ progress.streak }}</p>
        <p class="muted">{{ $t('home.streak', { n: progress.streak }, progress.streak) }}</p>
      </BaseCard>
      <BaseCard class="tile">
        <p class="big num">
          <template v-if="progress.wpmGain !== null">{{ progress.wpmGain >= 0 ? '+' : '' }}{{ Math.round(progress.wpmGain * 100) }} %</template>
          <template v-else>–</template>
        </p>
        <p class="muted">{{ $t('dashboard.vsBaseline') }}</p>
        <p v-if="progress.latestWpm" class="num">{{ progress.baselineWpm }} → {{ progress.latestWpm }} WPM</p>
        <p v-else class="muted">{{ $t('dashboard.noBaseline') }}</p>
      </BaseCard>
    </div>
    <BaseCard class="stack">
      <p class="muted">
        {{ $t(progress.weeklyTestDue ? 'home.testDue' : 'home.recommended') }}
        <span v-if="progress.weeklyTestDue" class="badge">{{ $t('dashboard.dueBadge') }}</span>
      </p>
      <h2>{{ $t(progress.recommended.titleKey) }}</h2>
      <RouterLink class="go" :to="`/exercise/${progress.recommended.id}`">{{ $t('home.start') }}</RouterLink>
    </BaseCard>
    <p><RouterLink to="/statistics">{{ $t('dashboard.toStatistics') }}</RouterLink></p>
  </main>
</template>

<style scoped lang="scss">
.tile { display: grid; justify-items: start; gap: var(--space-2); p { margin: 0; } }
.big { font: 700 2.6rem / 1.1 var(--font-ui); }
.go {
  display: inline-flex; align-items: center; min-height: 44px; padding: 0 var(--space-6);
  background: var(--c-accent); color: var(--c-accent-ink); border-radius: var(--radius-pill); font-weight: 700; text-decoration: none; width: fit-content;
}
.badge { margin-left: var(--space-2); padding: 2px var(--space-3); border-radius: var(--radius-pill); border: 2px solid var(--c-warn); color: var(--c-warn); font-weight: 700; font-size: var(--fs-xs); }
</style>
