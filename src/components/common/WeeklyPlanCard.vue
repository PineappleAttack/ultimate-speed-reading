<script setup>
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import BaseCard from './BaseCard.vue';
import BaseButton from './BaseButton.vue';
import { buildWeeklyPlan } from '@/core/weeklyPlan.js';
import { getPlan, suggestPlan, plannedSeconds } from '@/data/plans.js';
import { exercises, getExercise } from '@/exercises/registry.js';
import { useProgressStore, EYE_DAILY_LIMIT_MIN } from '@/stores/progress.js';
import { useSettingsStore } from '@/stores/settings.js';
import { useSessionStore } from '@/stores/session.js';

const { t, locale } = useI18n();
const router = useRouter();
const progress = useProgressStore();
const settings = useSettingsStore();
const session = useSessionStore();

const plan = computed(() => {
  const base = getPlan(settings.planId) ?? getPlan(suggestPlan(progress.latestWpm ?? NaN));
  return buildWeeklyPlan({
    results: progress.results,
    exercises,
    baseSteps: base.steps,
    dailyGoalMin: settings.dailyGoalMin,
    eyeLimitMin: EYE_DAILY_LIMIT_MIN,
    allowFlashing: settings.photosensitivityAccepted,
    weeklyDue: progress.weeklyTestDue,
    todayMin: progress.todayMinutes,
    todayEyeMin: progress.todayEyeMinutes,
  });
});

function reasonText(r) {
  const area = r.category ? t(`category.${r.category}`) : '';
  if (r.key === 'test') return t(r.n === 0 ? 'plan.week.why.testToday' : 'plan.week.why.testLater', { n: r.n });
  if (r.key === 'struggling') return t('plan.week.why.struggling', { exercise: t(getExercise(r.exerciseId).titleKey) });
  return t(`plan.week.why.${r.key}`, { area, n: r.n ?? 0 });
}

const days = computed(() => plan.value.days.map((d) => {
  const date = new Date(d.date);
  const weekday = date.toLocaleDateString(locale.value, { weekday: 'long' });
  return {
    ...d,
    weekday,
    label: d.offset === 0 ? `${t('plan.week.today')}, ${weekday}` : weekday,
    focusText: d.focus ? t(`plan.week.focus.${d.focus}`) : '',
    minutes: Math.round(plannedSeconds(d.steps, exercises) / 60),
  };
}));

function startToday(day) {
  session.startSteps('weekly', day.steps);
  router.push('/session');
}
</script>

<template>
  <BaseCard class="stack week" aria-labelledby="week-title">
    <h2 id="week-title">{{ $t('plan.week.title') }}</h2>
    <p>{{ $t('plan.week.intro') }}</p>
    <h3>{{ $t('plan.week.whyTitle') }}</h3>
    <ul class="why">
      <li v-for="r in plan.reasons" :key="r.key + (r.category ?? r.exerciseId ?? '')">{{ reasonText(r) }}</li>
    </ul>
    <ol class="days" :aria-label="$t('plan.week.listLabel')">
      <li v-for="d in days" :key="d.offset" class="day" :class="{ 'day--off': d.kind !== 'train' }">
        <p class="head">
          <strong>{{ d.label }}</strong>
          <template v-if="d.kind === 'train'">
            <span class="muted"> · {{ d.focusText }} · {{ $t('plan.week.minutes', { n: d.minutes }) }}</span>
            <span v-if="d.test" class="badge">{{ $t('plan.week.testDay') }}</span>
          </template>
          <span v-else class="muted"> · {{ $t(d.kind === 'rest' ? 'plan.week.rest' : 'plan.week.done') }}</span>
        </p>
        <details v-if="d.kind === 'train'">
          <summary>{{ $t('plan.week.exercises', { n: d.steps.length }) }}</summary>
          <ol class="steps">
            <li v-for="(s, i) in d.steps" :key="i"><span class="phase">{{ $t(`phase.${s.phase}`) }}</span> {{ $t(getExercise(s.exerciseId).titleKey) }}</li>
          </ol>
        </details>
        <BaseButton v-if="d.kind === 'train' && d.offset === 0" @click="startToday(d)">{{ $t('plan.week.startToday') }}</BaseButton>
      </li>
    </ol>
  </BaseCard>
</template>

<style scoped lang="scss">
.days { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-3); }
.day { padding: var(--space-3) 0; border-top: 1px solid var(--c-line); display: grid; gap: var(--space-2); justify-items: start; &--off { color: var(--c-ink-soft); } }
.head { margin: 0; }
.why { margin: 0; padding-left: 1.3em; li { margin-bottom: var(--space-1); } }
.badge { margin-left: var(--space-2); padding: 2px var(--space-3); border-radius: var(--radius-pill); border: 2px solid var(--c-accent); color: var(--c-accent); font-weight: 700; font-size: var(--fs-xs); }
.steps { margin: var(--space-2) 0 0; padding-left: 1.3em; }
.phase { color: var(--c-ink-soft); font-size: var(--fs-xs); margin-right: var(--space-1); }
summary { cursor: pointer; }
</style>
