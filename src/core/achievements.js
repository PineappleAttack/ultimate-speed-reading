/**
 * Achievements and milestones, derived from the stored results. Nothing is stored per achievement:
 * the earned date is the timestamp of the run that first reached it, so importing a backup
 * restores them. Pure functions, no Vue.
 */

import { dayKey } from './time.js';

/** Eye comfort exercises (E15 to E19). They make no claim about eyesight. */
export const RELAX_IDS = ['eye-palming', 'eye-swinging', 'eye-shifting', 'eye-blinking', 'eye-nearfar'];

export const DAY_TIERS = [3, 7, 30, 100];
export const STREAK_TIERS = [3, 7, 14, 30];
export const LEVEL_TIERS = [1, 5, 10];
export const COMPREHENSION_TIERS = [80, 90, 100];
export const GAIN_TIERS = [10, 25, 50];
export const RELAX_TIERS = [1, 10, 25];

const byTime = (a, b) => a.timestamp - b.timestamp;

/** Timestamp of the n-th entry (1-based) of a sorted list of timestamps, or null. */
const nth = (times, n) => times[n - 1] ?? null;

/** First timestamp of each distinct training day, oldest first. */
function dayStarts(results) {
  const seen = new Map();
  for (const r of results) if (!seen.has(dayKey(r.timestamp))) seen.set(dayKey(r.timestamp), r.timestamp);
  return [...seen.values()];
}

/** When did a streak of `n` training days in a row first exist? */
export function streakReachedAt(results, n) {
  const starts = dayStarts(results);
  let run = 0;
  let prev = null;
  for (const t of starts) {
    const d = new Date(t);
    const noon = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12).getTime();
    run = prev !== null && Math.round((noon - prev) / 86400000) === 1 ? run + 1 : 1;
    prev = noon;
    if (run >= n) return t;
  }
  return null;
}

/** Per exercise, when a run first happened above the start level (a level-up). Sorted. */
function levelUpTimes(results, exercises) {
  const start = Object.fromEntries(exercises.filter((e) => e.adaptive).map((e) => [e.id, e.startLevel]));
  const first = new Map();
  for (const r of results) {
    if (r.exerciseId in start && r.level > start[r.exerciseId] && !first.has(r.exerciseId)) first.set(r.exerciseId, r.timestamp);
  }
  return [...first.values()].sort((a, b) => a - b);
}

const valid = (r) => !r.repeated && r.raw?.assisted !== true;

function comprehensionAt(results, exercises, pct) {
  const reading = new Set(exercises.filter((e) => e.category === 'reading').map((e) => e.id));
  const hit = results.find((r) => reading.has(r.exerciseId) && valid(r) && Math.round((r.raw?.comprehension ?? 0) * 100) >= pct);
  return hit?.timestamp ?? null;
}

function gainAt(results, pct) {
  const runs = results.filter((r) => r.exerciseId === 'reading-normal' && !r.repeated && r.passed && Number.isFinite(r.raw?.transferWpm));
  if (runs.length < 2) return null;
  const base = runs[0].raw.transferWpm;
  return runs.slice(1).find((r) => r.raw.transferWpm / base - 1 >= pct / 100)?.timestamp ?? null;
}

function explorerAt(results, exercises) {
  const catOf = Object.fromEntries(exercises.map((e) => [e.id, e.category]));
  const firstOf = {};
  for (const r of results) { const c = catOf[r.exerciseId]; if (c && !(c in firstOf)) firstOf[c] = r.timestamp; }
  const times = Object.values(firstOf);
  return times.length >= 3 ? Math.max(...times) : null;
}

/**
 * Definition list. `titleKey` and `descKey` live under `ach.` in the i18n files, `params` fill the {n} placeholder.
 * @returns {{ id:string, group:string, titleKey:string, descKey:string, params:object, at:(ctx:object) => number|null }[]}
 */
export function definitions() {
  const tiered = (group, tiers, at) => tiers.map((n) => ({
    id: `${group}-${n}`, group, titleKey: `ach.${group}.title`, descKey: `ach.${group}.desc`, params: { n }, at: (ctx) => at(ctx, n),
  }));
  const single = (id, at) => ({ id, group: 'first', titleKey: `ach.${id}.title`, descKey: `ach.${id}.desc`, params: {}, at });
  return [
    single('firstRun', ({ results }) => results[0]?.timestamp ?? null),
    single('firstBaseline', ({ results }) => results.find((r) => r.exerciseId === 'reading-normal' && !r.repeated && r.passed)?.timestamp ?? null),
    single('explorer', ({ results, exercises }) => explorerAt(results, exercises)),
    ...tiered('days', DAY_TIERS, ({ results }, n) => nth(dayStarts(results), n)),
    ...tiered('streak', STREAK_TIERS, ({ results }, n) => streakReachedAt(results, n)),
    ...tiered('levels', LEVEL_TIERS, ({ results, exercises }, n) => nth(levelUpTimes(results, exercises), n)),
    ...tiered('comprehension', COMPREHENSION_TIERS, ({ results, exercises }, n) => comprehensionAt(results, exercises, n)),
    ...tiered('gain', GAIN_TIERS, ({ results }, n) => gainAt(results, n)),
    ...tiered('relax', RELAX_TIERS, ({ results }, n) => nth(results.filter((r) => RELAX_IDS.includes(r.exerciseId)).map((r) => r.timestamp), n)),
  ];
}

/**
 * Evaluate all achievements against the results.
 * @param {{ exerciseId:string, timestamp:number }[]} results
 * @param {{ id:string, category:string, adaptive?:boolean, startLevel?:number }[]} exercises
 * @returns {{ id:string, group:string, titleKey:string, descKey:string, params:object, earnedAt:number|null }[]}
 */
export function evaluateAchievements(results, exercises) {
  const ctx = { results: [...results].sort(byTime), exercises };
  return definitions().map(({ at, ...d }) => ({ ...d, earnedAt: at(ctx) }));
}

/** Ids of the earned achievements. */
export const earnedIds = (list) => list.filter((a) => a.earnedAt !== null).map((a) => a.id);

/** Earned achievements the person has not been told about yet. `announced === null` means nothing is pending. */
export const pendingAchievements = (list, announced) => (Array.isArray(announced) ? list.filter((a) => a.earnedAt !== null && !announced.includes(a.id)) : []);

