<script setup>
import { RouterLink } from 'vue-router';
import BaseCard from '@/components/common/BaseCard.vue';
import BackupReminder from '@/components/common/BackupReminder.vue';
import AchievementNote from '@/components/common/AchievementNote.vue';
import DailyGoalReminder from '@/components/common/DailyGoalReminder.vue';
import DailyGoalRing from '@/components/common/DailyGoalRing.vue';
import { useProgressStore } from '@/stores/progress.js';
import { useSettingsStore } from '@/stores/settings.js';
import { useSessionStore } from '@/stores/session.js';

const progress = useProgressStore();
const settings = useSettingsStore();
const session = useSessionStore();
</script>

<template>
  <main class="page stack">
    <h1>{{ $t('home.title') }}</h1>
    <BackupReminder />
    <DailyGoalReminder />
    <AchievementNote />
    <BaseCard v-if="session.resumable" class="next">
      <p class="muted">{{ $t('plan.resumeTitle') }}</p>
      <p>{{ $t('plan.resumeText', { n: session.state.index, total: session.total }) }}</p>
      <RouterLink class="go" to="/session">{{ $t('plan.resume') }}</RouterLink>
    </BaseCard>
    <BaseCard class="next">
      <p class="muted">
        {{ $t(progress.weeklyTestDue ? 'home.testDue' : 'home.recommended') }}
        <span v-if="progress.weeklyTestDue" class="badge">{{ $t('dashboard.dueBadge') }}</span>
      </p>
      <h2>{{ $t(progress.recommended.titleKey) }}</h2>
      <p>{{ $t(progress.recommended.instructionsKey) }}</p>
      <RouterLink class="go" :to="`/exercise/${progress.recommended.id}`">{{ $t('home.start') }}</RouterLink>
    </BaseCard>
    <div class="grid-auto">
      <BaseCard class="row">
        <DailyGoalRing :fraction="progress.goalProgress" :minutes="progress.todayMinutes" :goal="settings.dailyGoalMin" :label="$t('home.dailyGoal')" />
        <p class="muted">{{ $t('home.today') }}</p>
      </BaseCard>
      <BaseCard>
        <p class="muted">{{ $t('home.baseline') }}</p>
        <p v-if="progress.baselineWpm" class="big num">{{ progress.baselineWpm }}<span class="muted"> WPM</span></p>
        <p v-else class="muted">{{ $t('home.noBaseline') }}</p>
        <p v-if="progress.wpmGain !== null" class="num">{{ $t('home.gain', { n: Math.round(progress.wpmGain * 100) }) }}</p>
      </BaseCard>
    </div>
    <p class="links"><RouterLink to="/statistics">{{ $t('home.toStatistics') }}</RouterLink><RouterLink to="/achievements">{{ $t('ach.toPage') }}</RouterLink></p>
    <p v-if="!progress.persistent" class="warn" role="alert">{{ $t('storage.memoryBanner') }}</p>
  </main>
</template>

<style scoped lang="scss">
.next h2 { margin-bottom: var(--space-2); }
.go {
  display: inline-flex; align-items: center; min-height: 44px; padding: 0 var(--space-6);
  background: var(--c-accent); color: var(--c-accent-ink); border-radius: var(--radius-pill); font-weight: 700; text-decoration: none;
}
.badge { margin-left: var(--space-2); padding: 2px var(--space-3); border-radius: var(--radius-pill); border: 2px solid var(--c-warn); color: var(--c-warn); font-weight: 700; font-size: var(--fs-xs); }
.big { font: 700 2.6rem / 1.1 var(--font-ui); margin: 0 0 var(--space-2); }
.warn { color: var(--c-warn); font-weight: 700; }
</style>
