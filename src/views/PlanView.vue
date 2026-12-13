<script setup>
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import BaseCard from '@/components/common/BaseCard.vue';
import BaseButton from '@/components/common/BaseButton.vue';
import WeeklyPlanCard from '@/components/common/WeeklyPlanCard.vue';
import { PLANS, buildSteps, plannedSeconds, suggestPlan } from '@/data/plans.js';
import { exercises, getExercise } from '@/exercises/registry.js';
import { useProgressStore } from '@/stores/progress.js';
import { useSettingsStore } from '@/stores/settings.js';
import { useSessionStore } from '@/stores/session.js';

const route = useRoute();
const router = useRouter();
const progress = useProgressStore();
const settings = useSettingsStore();
const session = useSessionStore();

const suggested = computed(() => route.query.suggest || suggestPlan(progress.latestWpm ?? NaN));
const opts = computed(() => ({ weeklyDue: progress.weeklyTestDue, allowFlashing: settings.photosensitivityAccepted, exercises }));
const view = computed(() => PLANS.map((p) => {
  const steps = buildSteps(p, opts.value);
  return { p, steps, minutes: Math.round(plannedSeconds(steps, exercises) / 60) };
}));

function begin(id) {
  settings.planId = id;
  session.start(id, opts.value);
  router.push('/session');
}
</script>

<template>
  <main class="page stack">
    <h1>{{ $t('plan.title') }}</h1>
    <p>{{ $t('plan.intro') }}</p>
    <BaseCard v-if="session.resumable" class="stack">
      <h2>{{ $t('plan.resumeTitle') }}</h2>
      <p>{{ $t('plan.resumeText', { n: session.state.index, total: session.total }) }}</p>
      <div class="row">
        <BaseButton @click="router.push('/session')">{{ $t('plan.resume') }}</BaseButton>
        <BaseButton variant="secondary" @click="session.clear()">{{ $t('plan.discard') }}</BaseButton>
      </div>
    </BaseCard>
    <WeeklyPlanCard />
    <h2>{{ $t('plan.week.fixedTitle') }}</h2>
    <p v-if="progress.weeklyTestDue" class="due" role="note">{{ $t('plan.testIncluded') }}</p>
    <div class="grid-auto">
      <BaseCard v-for="v in view" :key="v.p.id" class="stack plan">
        <p class="muted">
          {{ $t('plan.minutes', { n: v.p.minutes }) }}
          <span v-if="v.p.id === suggested" class="badge">{{ $t('plan.suggested') }}</span>
          <span v-if="v.p.id === settings.planId" class="badge badge--on">{{ $t('plan.current') }}</span>
        </p>
        <h2>{{ $t(v.p.titleKey) }}</h2>
        <p>{{ $t(v.p.descKey) }}</p>
        <ol class="steps">
          <li v-for="(s, i) in v.steps" :key="i"><span class="phase">{{ $t(`phase.${s.phase}`) }}</span> {{ $t(getExercise(s.exerciseId).titleKey) }}</li>
        </ol>
        <p class="muted num">{{ $t('plan.planned', { n: v.minutes }) }}</p>
        <BaseButton :variant="v.p.id === suggested ? 'primary' : 'secondary'" @click="begin(v.p.id)">{{ $t('plan.start') }}</BaseButton>
      </BaseCard>
    </div>
  </main>
</template>

<style scoped lang="scss">
.due { color: var(--c-warn); font-weight: 700; }
.badge { margin-left: var(--space-2); padding: 2px var(--space-3); border-radius: var(--radius-pill); border: 2px solid var(--c-accent); color: var(--c-accent); font-weight: 700; font-size: var(--fs-xs); &--on { border-color: var(--c-good); color: var(--c-good); } }
.steps { margin: 0; padding-left: 1.3em; li { margin-bottom: var(--space-1); } }
.phase { color: var(--c-ink-soft); font-size: var(--fs-xs); margin-right: var(--space-1); }
.plan { align-content: start; }
</style>
