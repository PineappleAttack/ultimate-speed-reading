/**
 * Adaptive weekly training plan. Pure logic, no Vue and no storage.
 *
 * The plan covers the next seven days, starting today. It builds on the plan chosen in the
 * onboarding wizard (its exercises come first) and shifts the mix of reading, memory and eye
 * work towards the weakest or most neglected area. Eye work never exceeds the daily eye limit.
 * Every choice is returned as a reason, so the interface can explain why the week looks as it does.
 *
 * @typedef {{ exerciseId:string, phase:'test'|'warmup'|'reading'|'memory'|'cooldown' }} PlanStep
 * @typedef {'reading'|'eye'|'memory'} Category
 * @typedef {{ key:string, category?:Category, exerciseId?:string, n?:number }} Reason
 * @typedef {{ offset:number, date:number, kind:'train'|'rest'|'done', focus:Category|'balanced'|null, test:boolean, steps:PlanStep[], seconds:number, eyeSeconds:number }} PlanDay
 */

import { DAY_MS } from './time.js';
import { categoryAverages } from './progressStats.js';

export const WEEK_DAYS = 7;
/** Rest days, as offsets from today. A day with the weekly test is never a rest day. */
const REST_OFFSETS = [3, 6];
const MIN_BUDGET_S = 300;
/** Share of a day's time that goes to the focus area. The other two areas share the rest. */
const FOCUS_SHARE = 0.6;
const NEGLECT_DAYS = 14;
const TEST_ID = 'reading-normal';
/** Calm eye exercises. They close an eye block (cool-down) and make no claim about eyesight. */
export const COMFORT_EYE = ['eye-focus', 'eye-palming', 'eye-swinging', 'eye-shifting', 'eye-blinking', 'eye-nearfar'];
const CATEGORIES = ['reading', 'memory', 'eye'];
const PHASE = { reading: 'reading', memory: 'memory' };

/**
 * Categories from weakest to strongest. A category without scored runs counts as weakest;
 * ties keep the order reading, memory, eye. Without any scored run there is no ranking.
 * @returns {Category[]|null}
 */
export function rankCategories(results, exercises) {
  const avg = categoryAverages(results, exercises);
  if (CATEGORIES.every((c) => avg[c] === null)) return null;
  return [...CATEGORIES].sort((a, b) => (avg[a] ?? -1) - (avg[b] ?? -1));
}

/** Exercises whose last three runs failed at least twice, per category. */
export function strugglingExercises(results, exercises) {
  const out = [];
  for (const e of exercises) {
    if (!e.scored || e.id === TEST_ID) continue;
    const last = results
      .filter((r) => r.exerciseId === e.id && r.raw?.assisted !== true)
      .sort((a, b) => a.timestamp - b.timestamp)
      .slice(-3);
    if (last.length >= 2 && last.filter((r) => r.passed === false).length >= 2) out.push(e.id);
  }
  return out;
}

/** Categories without a single run in the last 14 days, while the person trained something else. */
export function neglectedCategories(results, exercises, now) {
  const catOf = Object.fromEntries(exercises.map((e) => [e.id, e.category]));
  const recent = results.filter((r) => now - r.timestamp <= NEGLECT_DAYS * DAY_MS && catOf[r.exerciseId]);
  if (!recent.length) return [];
  const seen = new Set(recent.map((r) => catOf[r.exerciseId]));
  return CATEGORIES.filter((c) => !seen.has(c));
}

/**
 * Focus per training day: the weaker of reading and memory twice, the other once, two balanced days.
 * Eye work is never the focus. It stays a short warm-up and cool-down within the daily eye limit.
 */
export function focusSequence(ranking) {
  const main = ranking?.filter((c) => c !== 'eye');
  if (!main) return ['balanced', 'balanced', 'balanced', 'balanced', 'balanced'];
  return [main[0], main[1], main[0], 'balanced', main[1]];
}

/** Seconds per category for one day. The eye share is capped; what it cannot take goes to the others. */
export function splitBudget(focus, budgetS, eyeCapS) {
  const share = Object.fromEntries(CATEGORIES.map((c) => [c, focus === 'balanced' ? budgetS / 3 : (c === focus ? FOCUS_SHARE : (1 - FOCUS_SHARE) / 2) * budgetS]));
  const eye = Math.max(0, Math.min(share.eye, eyeCapS));
  const extra = (share.eye - eye) / 2;
  return { reading: share.reading + extra, memory: share.memory + extra, eye };
}

/**
 * @param {Object} o
 * @param {{ exerciseId:string, timestamp:number, progressScore?:number, passed?:boolean, raw?:object }[]} o.results
 * @param {{ id:string, category:Category, scored:boolean, flashing:boolean, estimatedSec:number }[]} o.exercises
 * @param {PlanStep[]} [o.baseSteps] steps of the plan from the onboarding wizard
 * @param {number} o.dailyGoalMin
 * @param {number} o.eyeLimitMin
 * @param {boolean} o.allowFlashing
 * @param {boolean} o.weeklyDue the weekly reading test is due now
 * @param {number} [o.todayMin] minutes already trained today
 * @param {number} [o.todayEyeMin] eye minutes already trained today
 * @param {number} [o.now]
 * @returns {{ days:PlanDay[], reasons:Reason[], ranking:Category[]|null }}
 */
export function buildWeeklyPlan(o) {
  const { results, exercises, baseSteps = [], dailyGoalMin, eyeLimitMin, allowFlashing, weeklyDue, todayMin = 0, todayEyeMin = 0, now = Date.now() } = o;
  const usable = exercises.filter((e) => e.id !== TEST_ID && (allowFlashing || !e.flashing));
  const ranking = rankCategories(results, exercises);
  const struggling = new Set(strugglingExercises(results, exercises));
  const neglected = neglectedCategories(results, exercises, now);
  const baseIdx = new Map(baseSteps.map((s, i) => [s.exerciseId, i]));

  // Day of the next weekly test.
  const lastTest = results.filter((r) => r.exerciseId === TEST_ID).reduce((m, r) => Math.max(m, r.timestamp), 0);
  const testOffset = weeklyDue || !lastTest ? 0 : Math.ceil((lastTest + 7 * DAY_MS - now) / DAY_MS);
  const rest = new Set(REST_OFFSETS.map((d) => (d === testOffset ? d - 1 : d)));

  /** Last time an exercise was done or planned; planning an exercise pushes it back in the rotation. */
  const last = new Map();
  results.forEach((r) => last.set(r.exerciseId, Math.max(last.get(r.exerciseId) ?? 0, r.timestamp)));

  // Struggling exercises first, then the onboarding plan's exercises, each group by longest ago.
  const byPriority = (a, b) => (Number(struggling.has(b.id)) - Number(struggling.has(a.id)))
    || (Number(baseIdx.has(b.id)) - Number(baseIdx.has(a.id)))
    || (last.get(a.id) ?? 0) - (last.get(b.id) ?? 0)
    || (baseIdx.get(a.id) ?? 0) - (baseIdx.get(b.id) ?? 0);

  /** Pick exercises of a category until the time share is used; always at least one. */
  function pick(list, shareS, maxS = Infinity) {
    const chosen = [];
    let sum = 0;
    for (const e of list) {
      if (sum + e.estimatedSec > maxS) continue;
      if (chosen.length && sum + e.estimatedSec > shareS * 1.15) continue;
      chosen.push(e);
      sum += e.estimatedSec;
      if (sum >= shareS) break;
    }
    return chosen;
  }

  const trainFocus = focusSequence(ranking);
  let trainIdx = 0;
  /** @type {PlanDay[]} */
  const days = [];
  for (let offset = 0; offset < WEEK_DAYS; offset += 1) {
    const date = now + offset * DAY_MS;
    const test = offset === testOffset;
    const base = { offset, date, test, steps: [], seconds: 0, eyeSeconds: 0 };
    if (offset === 0 && todayMin >= dailyGoalMin) { days.push({ ...base, kind: 'done', focus: null }); continue; }
    if (rest.has(offset) && !test) { days.push({ ...base, kind: 'rest', focus: null }); continue; }

    const focus = trainFocus[trainIdx % trainFocus.length];
    trainIdx += 1;
    const budgetS = Math.max(MIN_BUDGET_S, (dailyGoalMin - (offset === 0 ? todayMin : 0)) * 60);
    const testS = test ? exercises.find((e) => e.id === TEST_ID)?.estimatedSec ?? 0 : 0;
    const eyeCapS = Math.max(0, (eyeLimitMin - (offset === 0 ? todayEyeMin : 0)) * 60);
    const share = splitBudget(focus, Math.max(MIN_BUDGET_S, budgetS - testS), eyeCapS);

    /** @type {PlanStep[]} */
    const steps = test ? [{ exerciseId: TEST_ID, phase: 'test' }] : [];
    const eyeAll = usable.filter((e) => e.category === 'eye').sort(byPriority);
    const comfort = eyeAll.filter((e) => COMFORT_EYE.includes(e.id));
    const train = eyeAll.filter((e) => !COMFORT_EYE.includes(e.id));
    // One calm exercise closes the eye block; the rest of the eye time warms up.
    const cool = share.eye >= 60 ? pick(comfort, Math.min(share.eye / 3, 90), eyeCapS).slice(0, 1) : [];
    const coolS = cool.reduce((s, e) => s + e.estimatedSec, 0);
    const warm = pick(train, share.eye - coolS, eyeCapS - coolS);
    const main = (cat) => pick(usable.filter((e) => e.category === cat).sort(byPriority), share[cat]);
    const reading = main('reading');
    const memory = main('memory');

    warm.forEach((e) => steps.push({ exerciseId: e.id, phase: 'warmup' }));
    reading.forEach((e) => steps.push({ exerciseId: e.id, phase: PHASE.reading }));
    memory.forEach((e) => steps.push({ exerciseId: e.id, phase: PHASE.memory }));
    cool.forEach((e) => steps.push({ exerciseId: e.id, phase: 'cooldown' }));

    const est = Object.fromEntries(exercises.map((e) => [e.id, e]));
    steps.forEach((s) => {
      last.set(s.exerciseId, date);
      const e = est[s.exerciseId];
      base.seconds += e.estimatedSec;
      if (e.category === 'eye') base.eyeSeconds += e.estimatedSec;
    });
    days.push({ ...base, kind: 'train', focus, steps });
  }

  /** @type {Reason[]} */
  const reasons = [];
  if (!ranking) reasons.push({ key: 'noData' });
  else {
    reasons.push({ key: 'weak', category: ranking.find((c) => c !== 'eye') });
    neglected.forEach((c) => reasons.push({ key: 'neglected', category: c, n: NEGLECT_DAYS }));
  }
  [...struggling].slice(0, 3).forEach((id) => reasons.push({ key: 'struggling', exerciseId: id }));
  if (days.some((d) => d.test)) reasons.push({ key: 'test', n: days.find((d) => d.test).offset });
  reasons.push({ key: 'eyeLimit', n: eyeLimitMin });
  reasons.push({ key: 'goal', n: dailyGoalMin });
  reasons.push({ key: 'rest', n: days.filter((d) => d.kind === 'rest').length });
  return { days, reasons, ranking };
}
