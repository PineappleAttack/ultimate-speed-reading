<script setup>
import { ref, computed, shallowRef, onMounted, onBeforeUnmount, defineAsyncComponent, watch } from 'vue';
import { useRoute, useRouter, RouterLink } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { getExercise, scoreRun } from '@/exercises/registry.js';
import { useExerciseRunner } from '@/core/useExerciseRunner.js';
import { useWakeLock } from '@/core/useWakeLock.js';
import { useKeyboard } from '@/core/useKeyboard.js';
import { useReducedMotion } from '@/core/useReducedMotion.js';
import { unlockAudio } from '@/core/useAudio.js';
import { newSeed } from '@/core/useRandom.js';
import { readingVerdict } from '@/core/staircase.js';
import { pickContent } from '@/core/contentPicker.js';
import { loadPool } from '@/core/content.js';
import { useProgressStore, APP_VERSION, EYE_DAILY_LIMIT_MIN } from '@/stores/progress.js';
import { useSettingsStore } from '@/stores/settings.js';
import { useSessionStore } from '@/stores/session.js';
import { PLANS, suggestPlan } from '@/data/plans.js';
import ExerciseIntro from '@/components/exercise/ExerciseIntro.vue';
import CountdownOverlay from '@/components/exercise/CountdownOverlay.vue';
import ExerciseShell from '@/components/exercise/ExerciseShell.vue';
import AchievementNote from '@/components/common/AchievementNote.vue';
import ExerciseResult from '@/components/exercise/ExerciseResult.vue';
import BaseButton from '@/components/common/BaseButton.vue';
import EyeSpeedControl from '@/components/exercise/EyeSpeedControl.vue';
import { normalizeEyeSpeed, speedFactor as factorFor, createSpeedLog } from '@/core/eyeSpeed.js';

const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const progressStore = useProgressStore();
const settings = useSettingsStore();
const session = useSessionStore();
const reduced = useReducedMotion();
const wake = useWakeLock();
const runner = useExerciseRunner();

// Speed regulator for eye exercises: the choice is a setting, so it is remembered.
// Reduced motion never allows "fast".
const speedKey = computed({
  get: () => {
    const k = normalizeEyeSpeed(settings.eyeSpeed);
    return reduced.value && k === 'fast' ? 'normal' : k;
  },
  set: (v) => { settings.eyeSpeed = normalizeEyeSpeed(v); },
});
const speedFactor = computed(() => factorFor(settings.eyeSpeed, reduced.value));
const speedLog = createSpeedLog();
watch(speedFactor, (f) => speedLog.note(f));

const def = computed(() => getExercise(route.params.id));
const level = ref(1);
const params = ref({});
const seed = ref(0);
const content = shallowRef(null);
const repeated = ref(false);
const loadError = ref('');
const result = ref(null);
const levelChange = ref(0);
const previousScore = ref(null);
const bestBefore = ref(0);
const lines = ref([]);
const clock = ref(0);
const saved = ref(true);
let ticker = null;

const Component = computed(() => (def.value ? defineAsyncComponent(def.value.component) : null));
const inSession = computed(() => route.query.session === '1' && session.current?.exerciseId === def.value?.id);
const sessionMode = computed(() => route.query.session === '1' && session.state.active);
const next = computed(() => (sessionMode.value ? '/session' : '/'));
const suggestion = computed(() => {
  const r = result.value;
  if (!r || r.exerciseId !== 'reading-normal' || settings.planId) return '';
  return suggestPlan(r.passed ? r.raw.transferWpm : NaN);
});

async function prepare() {
  runner.reset();
  result.value = null; content.value = null; loadError.value = ''; levelChange.value = 0; clock.value = 0;
  const d = def.value;
  if (!d) return;
  level.value = d.adaptive ? progressStore.levelOf(d.id, d.startLevel) : 1;
  params.value = d.paramsForLevel(level.value);
  seed.value = newSeed();
  previousScore.value = progressStore.forExercise(d.id).at(-1)?.progressScore ?? null;
  bestBefore.value = progressStore.best(d.id);
  saved.value = progressStore.persistent;
  runner.intro();
  if (d.content) {
    try {
      const pool = await loadPool(d.content.pool, settings.language);
      if (['wordlists', 'sentences'].includes(d.content.pool)) {
        content.value = pool;
        repeated.value = false;
      } else {
        const pick = pickContent(pool, progressStore.seen);
        if (!pick) throw new Error('empty');
        content.value = pick.item;
        repeated.value = pick.repeated;
      }
    } catch {
      loadError.value = t('exercise.contentError');
    }
  }
}

function start() {
  unlockAudio();
  runner.startCountdown();
}

function begin() {
  speedLog.reset(speedFactor.value);
  runner.start();
}

runner.on('running', () => {
  wake.request();
  clearInterval(ticker);
  ticker = setInterval(() => { clock.value = runner.elapsed(); }, 250);
});
runner.on('paused', () => { wake.release(); clearInterval(ticker); });
runner.on('stop', () => { wake.release(); clearInterval(ticker); });

function lineSet(d, raw) {
  const f = (v, unit = '') => `${v}${unit}`;
  switch (d.id) {
    case 'reading-normal': return [
      { label: t('res.transferWpm'), value: f(raw.transferWpm) },
      { label: t('res.rawWpm'), value: f(raw.rawWpm) },
      { label: t('res.comprehension'), value: `${raw.correct} / ${raw.total}` },
      { label: t('res.lix'), value: f(raw.lix) },
    ];
    case 'reading-rsvp': return [
      { label: t('res.trainingWpm'), value: f(raw.trainingWpm) },
      { label: t('res.comprehension'), value: `${raw.correct} / ${raw.total}` },
    ];
    case 'eye-schulte': return [
      { label: t('res.time'), value: `${(raw.timeMs / 1000).toFixed(1)} s` },
      { label: t('res.errors'), value: f(raw.errors) },
    ];
    case 'memory-digits': return [
      { label: t('res.maxSpan'), value: f(raw.maxSpan) },
      { label: t('res.trials'), value: `${raw.correctTrials} / ${raw.trials}` },
    ];
    case 'eye-saccade': return [
      { label: t('res.accuracy'), value: `${Math.round(raw.accuracy * 100)} %` },
      { label: t('res.vowels'), value: `${raw.entered ?? '–'} / ${raw.vowels}` },
    ];
    case 'eye-pursuit':
    case 'eye-eight': return [
      { label: t('res.hits'), value: `${raw.hits} / ${raw.events}` },
      { label: t('res.falsePresses'), value: f(raw.falsePresses) },
    ];
    case 'eye-peripheral': return [
      { label: t('res.accuracyFar'), value: `${Math.round(raw.accuracyFar * 100)} %` },
      { label: t('res.accuracyNear'), value: `${Math.round(raw.accuracyNear * 100)} %` },
    ];
    case 'eye-pyramid': return [
      { label: t('res.accuracy'), value: `${raw.correct} / ${raw.blocks}` },
    ];
    case 'memory-words': return [
      { label: t('res.recalled'), value: `${raw.recalled} / ${raw.total}` },
      { label: t('res.intrusions'), value: f(raw.intrusions) },
    ];
    case 'memory-pairs': return [
      { label: t('res.moves'), value: `${raw.moves} (${t('res.optimum', { n: raw.optimum })})` },
      { label: t('res.time'), value: `${(raw.timeMs / 1000).toFixed(1)} s` },
    ];
    case 'memory-nback': return [
      { label: t('res.dprime'), value: f(raw.dPrime) },
      { label: t('res.hits'), value: `${raw.hits} / ${raw.hits + raw.misses}` },
      { label: t('res.falseAlarms'), value: f(raw.falseAlarms) },
    ];
    case 'memory-simon':
    case 'memory-corsi': return [
      { label: t('res.maxSpan'), value: f(raw.maxSpan) },
      { label: t('res.trials'), value: `${raw.correctTrials} / ${raw.trials}` },
    ];
    case 'eye-zigzag': return [
      { label: t('res.accuracy'), value: `${Math.round(raw.accuracy * 100)} %` },
      { label: t('res.sum'), value: `${raw.entered ?? '–'} / ${raw.sum}` },
    ];
    case 'eye-focus': return [
      { label: t('res.breaths'), value: f(raw.breaths) },
    ];
    case 'eye-palming':
    case 'eye-swinging':
    case 'eye-shifting':
    case 'eye-blinking':
    case 'eye-nearfar': return [
      { label: t('res.time'), value: `${Math.round(raw.durationMs / 1000)} s` },
    ];
    case 'memory-sentence': return [
      { label: t('res.accuracy'), value: `${Math.round(raw.accuracy * 100)} %` },
      { label: t('res.words'), value: `${raw.wordsHit} / ${raw.wordsTotal}` },
      { label: t('res.displayTime'), value: `${Math.round(raw.displayMs)} ms` },
    ];
    case 'memory-story': return [
      { label: t('res.comprehension'), value: `${raw.correct} / ${raw.total}` },
    ];
    case 'eye-search':
    case 'eye-steady': return [
      { label: t('res.accuracy'), value: `${Math.round(raw.accuracy * 100)} %` },
      { label: t('res.targets'), value: `${raw.entered ?? '–'} / ${raw.count}` },
    ];
    case 'eye-ring':
    case 'memory-pattern': return [
      { label: t('res.accuracy'), value: `${Math.round(raw.accuracy * 100)} %` },
    ];
    case 'memory-opspan': return [
      { label: t('res.letters'), value: `${raw.recalled} / ${raw.letters}` },
      { label: t('res.sums'), value: `${raw.mathRight} / ${raw.mathTotal}` },
    ];
    case 'memory-names': return [
      { label: t('res.pairs'), value: `${raw.correct} / ${raw.total}` },
    ];
    case 'eye-clock':
    case 'eye-double': return [
      { label: t('res.accuracy'), value: `${Math.round(raw.accuracy * 100)} %` },
    ];
    case 'eye-gap': return [
      { label: t('res.accuracy'), value: `${Math.round(raw.accuracy * 100)} %` },
      { label: t('res.gapsRight'), value: `${raw.correct} / ${raw.trials}` },
    ];
    case 'eye-return': return [
      { label: t('res.accuracy'), value: `${Math.round(raw.accuracy * 100)} %` },
      { label: t('res.codesRight'), value: `${raw.correct} / ${raw.trials}` },
    ];
    case 'eye-targets': return [
      { label: t('res.targetsHit'), value: `${raw.hits} / ${raw.total}` },
      { label: t('res.meanTime'), value: raw.hits ? `${raw.meanMs} ms` : '–' },
      { label: t('res.precision'), value: `${Math.round(raw.precision * 100)} %` },
    ];
    case 'memory-updating': return [
      { label: t('res.boxes'), value: `${raw.correct} / ${raw.total}` },
    ];
    case 'memory-places': return [
      { label: t('res.places'), value: `${raw.correct} / ${raw.total}` },
    ];
    case 'memory-order': return [
      { label: t('res.pairsOrdered'), value: `${raw.right} / ${raw.pairs}` },
    ];
    default: return [];
  }
}

async function onFinished(raw) {
  const d = def.value;
  if (runner.state.value !== 'running') return;
  runner.evaluate();
  const isReading = d.category === 'reading';
  const recent = isReading ? progressStore.forExercise(d.id).filter((r) => r.level === level.value).slice(-2).map((r) => r.raw.comprehension) : [];
  const fullRaw = { ...raw, recent };
  const passed = d.levelPassed(fullRaw, params.value);
  const score = scoreRun(d, raw);
  const durationMs = Math.round(runner.elapsedMs);
  // A run that was ever slower than normal is an assisted run: it is kept, but it is not comparable.
  const storedRaw = def.value.speedAdjustable ? { ...raw, ...speedLog.summary() } : { ...raw };
  const assisted = storedRaw.assisted === true;
  const rec = {
    id: crypto.randomUUID(),
    exerciseId: d.id,
    timestamp: Date.now(),
    level: level.value,
    params: params.value,
    raw: storedRaw,
    passed,
    progressScore: score,
    contentId: content.value?.id ?? null,
    repeated: !!content.value && repeated.value,
    durationMs,
    appVersion: APP_VERSION,
  };
  await progressStore.addResult(rec);
  const inSessionNow = inSession.value;
  if (d.adaptive && !assisted) {
    const bounds = { min: d.minLevel, max: d.maxLevel };
    if (isReading) {
      // Reading: passed at avg >= 70%, failed at avg < 50%, in between the level stays.
      const verdict = readingVerdict(recent, raw.comprehension);
      if (verdict.passed) levelChange.value = progressStore.advance(d.id, true, bounds, d.startLevel).change;
      else if (verdict.failed) levelChange.value = progressStore.advance(d.id, false, bounds, d.startLevel).change;
    } else {
      levelChange.value = progressStore.advance(d.id, passed, bounds, d.startLevel).change;
    }
  }
  if (inSessionNow) session.completeCurrent(d.id, rec.id);
  lines.value = lineSet(d, raw);
  result.value = rec;
  runner.showResult();
}

function abort() {
  const back = route.query.session === '1' ? '/session' : '/';
  runner.abort();
  router.push(back);
}

function again() { prepare(); }

// Escape cancels the countdown and returns to the introduction.
useKeyboard({ Escape: () => { if (runner.state.value === 'countdown') { runner.abort(); runner.intro(); } } });

watch(() => route.params.id, prepare);
onMounted(prepare);
onBeforeUnmount(() => { clearInterval(ticker); wake.release(); runner.dispose(); });

const eyeLimitReached = computed(() => def.value?.category === 'eye' && progressStore.todayEyeMinutes >= EYE_DAILY_LIMIT_MIN);
const blocked = computed(() => {
  if (loadError.value) return loadError.value;
  if (def.value?.content && !content.value) return t('exercise.loading');
  if (def.value?.flashing && !settings.photosensitivityAccepted) return t('exercise.needsOptIn');
  return '';
});
const st = computed(() => runner.state.value);
</script>

<template>
  <div v-if="!def" class="page">
    <h1>{{ $t('exercise.notFound') }}</h1>
    <BaseButton @click="router.push('/catalog')">{{ $t('nav.catalog') }}</BaseButton>
  </div>
  <template v-else>
    <ExerciseIntro
      v-if="st === 'intro' || st === 'aborted'"
      :def="def" :level="level" :blocked="blocked" :reduced-motion="reduced" :eye-limit-reached="eyeLimitReached" :eye-minutes="Math.round(progressStore.todayEyeMinutes)" @start="start"
    >
      <template v-if="def.speedAdjustable" #speed>
        <EyeSpeedControl v-model="speedKey" :reduced-motion="reduced" name="eye-speed-intro" />
      </template>
    </ExerciseIntro>
    <CountdownOverlay v-else-if="st === 'countdown'" @done="begin" />
    <ExerciseShell
      v-else-if="st === 'running' || st === 'paused' || st === 'evaluating'"
      :title="$t(def.titleKey)" :progress="runner.progress.value" :elapsed-ms="clock"
      :paused="st === 'paused'" :auto-paused="runner.autoPaused.value"
      @pause="runner.pause()" @resume="runner.resume()" @abort="abort"
    >
      <template v-if="def.speedAdjustable" #tools>
        <EyeSpeedControl v-model="speedKey" compact :reduced-motion="reduced" name="eye-speed-live" />
      </template>
      <component
        :is="Component" :params="params" :seed="seed" :content="content" :paused="st === 'paused'"
        :speed="def.speedAdjustable ? speedFactor : undefined" @finished="onFinished" @progress="runner.setProgress($event)"
      />
    </ExerciseShell>
    <ExerciseResult
      v-else-if="st === 'result' && result"
      :def="def" :result="result" :lines="lines" :best="bestBefore" :previous="previousScore"
      :level-change="levelChange" :next-to="next" :next-label="sessionMode ? $t('session.next') : ''" :saved="saved" @again="again"
    >
      <AchievementNote />
      <p v-if="result.raw.assisted" class="muted" role="note">{{ $t('eyeSpeed.assistedNote') }}</p>
      <div v-if="suggestion" class="suggest stack">
        <h2>{{ $t('plan.suggestTitle') }}</h2>
        <p>{{ $t('plan.suggestText', { plan: $t(PLANS.find((p) => p.id === suggestion).titleKey) }) }}</p>
        <RouterLink class="suggest__go" :to="{ path: '/plan', query: { suggest: suggestion } }">{{ $t('plan.suggestAction') }}</RouterLink>
      </div>
    </ExerciseResult>
  </template>
</template>

<style scoped lang="scss">
.suggest { border-top: 1px solid var(--c-line); padding-top: var(--space-4); }
.suggest__go { display: inline-flex; align-items: center; min-height: 44px; width: fit-content; padding: 0 var(--space-5); border-radius: var(--radius-pill); border: 2px solid var(--c-accent); color: var(--c-accent); font-weight: 700; text-decoration: none; }
</style>
