import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { createResultStore, loadJson, saveJson, removeKey, buildExport, sanitizeResult } from '@/core/storage.js';
import { stepStaircase } from '@/core/staircase.js';
import { useSettingsStore } from './settings.js';
import { exercises } from '@/exercises/registry.js';
import { DAY_MS, dayKey, totalMinutes } from '@/core/time.js';
import { evaluateAchievements, earnedIds, pendingAchievements } from '@/core/achievements.js';
import { categoryAverages, backupDue as isBackupDue, recommendNext, goalFraction, currentStreak } from '@/core/progressStats.js';

/** Daily limit for eye exercises in minutes. */
export const EYE_DAILY_LIMIT_MIN = 10;

const LEVELS_KEY = 'speedr.levels.v1';
/** Ids of achievements already announced. Own key, so an import does not rewrite the settings. */
const ACHIEVEMENTS_KEY = 'speedr.achievements.v1';
export const APP_VERSION = '0.1.0';
/** The weekly reading test is due after this long. */
const WEEKLY_TEST_INTERVAL_MS = 7 * DAY_MS;

/** Keep only `{ level, streak }` entries with finite numbers, so a damaged localStorage value cannot reach the exercises. */
export function sanitizeLevels(stored) {
  const out = {};
  for (const [id, v] of Object.entries(stored ?? {})) {
    if (v && Number.isFinite(v.level) && Number.isFinite(v.streak ?? 0)) out[id] = { level: v.level, streak: v.streak ?? 0 };
  }
  return out;
}

export const useProgressStore = defineStore('progress', () => {
  const store = createResultStore();
  const results = ref([]);
  const seen = ref({});
  const levels = ref(sanitizeLevels(loadJson(LEVELS_KEY, {}))); // exerciseId -> { level, streak }
  const achievementsSeen = ref(loadJson(ACHIEVEMENTS_KEY, null)); // null until first load
  const loaded = ref(false);
  const persistent = ref(true);

  async function load() {
    persistent.value = await store.init();
    results.value = await store.listResults();
    seen.value = await store.seenMap();
    loaded.value = true;
    baselineAchievements();
  }

  /** Achievements earned before this feature existed, or before an import, are not announced as news. */
  function baselineAchievements() {
    if (!Array.isArray(achievementsSeen.value)) setSeen(earnedIds(achievements.value));
  }

  function setSeen(ids) {
    achievementsSeen.value = ids;
    saveJson(ACHIEVEMENTS_KEY, ids);
  }

  async function addResult(result) {
    baselineAchievements();
    await store.addResult(result);
    results.value = [...results.value, result].sort((a, b) => a.timestamp - b.timestamp);
    if (result.contentId) {
      await store.markSeen(result.contentId, result.timestamp);
      seen.value = { ...seen.value, [result.contentId]: result.timestamp };
    }
  }

  const levelOf = (id, fallback = 1) => levels.value[id]?.level ?? fallback;

  /** Apply the staircase for one run and persist the new level. */
  function advance(id, passed, bounds, startLevel) {
    const cur = levels.value[id] ?? { level: startLevel, streak: 0 };
    const next = stepStaircase(cur, passed, bounds);
    levels.value = { ...levels.value, [id]: { level: next.level, streak: next.streak } };
    saveJson(LEVELS_KEY, levels.value);
    return next;
  }

  function setLevel(id, level) {
    levels.value = { ...levels.value, [id]: { level, streak: 0 } };
    saveJson(LEVELS_KEY, levels.value);
  }

  const forExercise = (id) => results.value.filter((r) => r.exerciseId === id);
  const best = (id) => forExercise(id).filter((r) => r.raw?.assisted !== true).reduce((m, r) => Math.max(m, r.progressScore ?? 0), 0);

  /** Valid R1 runs: text not repeated, comprehension passed. */
  const baselineRuns = computed(() => forExercise('reading-normal').filter((r) => !r.repeated && r.passed));
  const baselineWpm = computed(() => baselineRuns.value[0]?.raw.transferWpm ?? null);
  const latestWpm = computed(() => baselineRuns.value.at(-1)?.raw.transferWpm ?? null);
  const wpmGain = computed(() => (baselineWpm.value && latestWpm.value ? latestWpm.value / baselineWpm.value - 1 : null));

  const achievements = computed(() => evaluateAchievements(results.value, exercises));
  const pendingAchievementList = computed(() => pendingAchievements(achievements.value, achievementsSeen.value));
  /** The person has seen the news: remember all earned achievements as announced. */
  function acknowledgeAchievements() {
    setSeen(earnedIds(achievements.value));
  }

  const streak = computed(() => currentStreak(results.value));

  function resultsFromToday() {
    const today = dayKey(Date.now());
    return results.value.filter((r) => dayKey(r.timestamp) === today);
  }

  const todayMinutes = computed(() => {
    return totalMinutes(resultsFromToday());
  });

  const todayEyeMinutes = computed(() => {
    const eyeIds = new Set(exercises.filter((e) => e.category === 'eye').map((e) => e.id));
    return totalMinutes(resultsFromToday().filter((r) => eyeIds.has(r.exerciseId)));
  });

  const weeklyTestDue = computed(() => {
    const last = forExercise('reading-normal').at(-1);
    return !last || Date.now() - last.timestamp > WEEKLY_TEST_INTERVAL_MS;
  });

  const categoryScores = computed(() => categoryAverages(results.value, exercises));
  const recommended = computed(() => recommendNext(results.value, exercises, { weeklyDue: weeklyTestDue.value }));
  const goalProgress = computed(() => goalFraction(todayMinutes.value, useSettingsStore().dailyGoalMin));
  const backupDue = computed(() => {
    const s = useSettingsStore();
    return isBackupDue({ lastExportAt: s.lastExportAt, firstRunAt: s.firstRunAt, resultCount: results.value.length });
  });

  async function exportData() {
    const settings = useSettingsStore();
    const data = buildExport({ results: results.value, seen: seen.value, appVersion: APP_VERSION });
    settings.lastExportAt = Date.now();
    return data;
  }

  /** @param {{ replace?: boolean }} [opts] replace swaps results and seen markers; the default merges by id. */
  async function importData(data, opts = {}) {
    if (opts.replace) await store.clearResults();
    for (const r of data.results) await store.addResult(sanitizeResult(r));
    for (const [id, ts] of Object.entries(data.seen ?? {})) await store.markSeen(id, ts);
    await load();
    acknowledgeAchievements(); // imported history is not news
  }

  async function wipe() {
    await store.clearAll();
    results.value = []; seen.value = {}; levels.value = {};
    removeKey(LEVELS_KEY);
    achievementsSeen.value = null;
    removeKey(ACHIEVEMENTS_KEY);
  }

  return {
    results, seen, levels, loaded, persistent,
    load, addResult, levelOf, advance, setLevel, forExercise, best,
    baselineRuns, baselineWpm, latestWpm, wpmGain, streak, todayMinutes, todayEyeMinutes, weeklyTestDue, categoryScores, recommended, goalProgress, backupDue,
    achievements, achievementsSeen, pendingAchievementList, acknowledgeAchievements,
    exportData, importData, wipe,
  };
});
