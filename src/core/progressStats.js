/** Pure helpers for the dashboard and statistics. Kept free of Vue so they are easy to test. */

import { DAY_MS, dayKey, msToMinutes } from './time.js';

export { DAY_MS };
export const BACKUP_REMINDER_DAYS = 14;

/**
 * Average progress score per category, using the last `perExercise` scored runs of each exercise.
 * @param {{ exerciseId:string, progressScore:number, timestamp:number }[]} results
 * @param {{ id:string, category:string, scored:boolean }[]} exercises
 * @returns {Record<string, number|null>}
 */
export function categoryAverages(results, exercises, perExercise = 5) {
  const out = { reading: null, eye: null, memory: null };
  for (const cat of Object.keys(out)) {
    const scores = [];
    for (const e of exercises.filter((x) => x.category === cat && x.scored)) {
      const runs = results.filter((r) => r.exerciseId === e.id && r.raw?.assisted !== true).sort((a, b) => a.timestamp - b.timestamp).slice(-perExercise);
      scores.push(...runs.map((r) => r.progressScore));
    }
    if (scores.length) out[cat] = Math.round(scores.reduce((s, x) => s + x, 0) / scores.length);
  }
  return out;
}

/**
 * Is a backup reminder due? After 14 days without an export, counted from the last export,
 * or from the first run when there never was one. Nothing to back up, no reminder.
 */
export function backupDue({ lastExportAt, firstRunAt, resultCount, now = Date.now(), days = BACKUP_REMINDER_DAYS }) {
  if (!resultCount) return false;
  const since = lastExportAt ?? firstRunAt;
  if (!since) return false;
  return now - since > days * DAY_MS;
}

/**
 * Recommend the next exercise.
 * The weekly reading test comes first when it is due. Otherwise the category that was
 * practised least in the last 10 runs, and in it the exercise that was done longest ago.
 * @param {{ exerciseId:string, timestamp:number }[]} results
 * @param {{ id:string, category:string }[]} exercises
 * @param {{ weeklyDue:boolean, testId?:string }} opts
 */
export function recommendNext(results, exercises, { weeklyDue, testId = 'reading-normal' }) {
  if (weeklyDue) return exercises.find((e) => e.id === testId) ?? exercises[0];
  const catOf = Object.fromEntries(exercises.map((e) => [e.id, e.category]));
  const recent = [...results].sort((a, b) => b.timestamp - a.timestamp).slice(0, 10);
  const counts = { reading: 0, eye: 0, memory: 0 };
  recent.forEach((r) => { if (catOf[r.exerciseId]) counts[catOf[r.exerciseId]] += 1; });
  const cat = Object.keys(counts).sort((a, b) => counts[a] - counts[b])[0];
  const last = (id) => results.filter((r) => r.exerciseId === id).reduce((m, r) => Math.max(m, r.timestamp), 0);
  return exercises
    .filter((e) => e.category === cat && e.id !== testId)
    .sort((a, b) => last(a.id) - last(b.id))[0] ?? exercises[0];
}

/** Chart points for one exercise: [{ t, v }] oldest first, repeated texts excluded. */
export function series(results, exerciseId, pick) {
  return results
    .filter((r) => r.exerciseId === exerciseId && !r.repeated)
    .sort((a, b) => a.timestamp - b.timestamp)
    .map((r) => ({ t: r.timestamp, v: pick(r) }))
    .filter((p) => Number.isFinite(p.v));
}

/** Share of the daily goal reached, 0..1. */
export const goalFraction = (minutes, goalMin) => (goalMin > 0 ? Math.min(1, minutes / goalMin) : 0);

/** Training days in a row up to today. Today may still be open, so a streak ending yesterday still counts. */
export function currentStreak(results, now = Date.now()) {
  const days = new Set(results.map((r) => dayKey(r.timestamp)));
  let n = 0;
  let t = now;
  if (!days.has(dayKey(t))) t -= DAY_MS;
  while (days.has(dayKey(t))) { n += 1; t -= DAY_MS; }
  return n;
}

/** Valid `HH:MM` reminder time? */
export const isValidTime = (value) => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

/**
 * Is the daily goal reminder due now? True from the chosen local time on, while today's goal is not reached.
 * @param {{ enabled:boolean, time:string, minutes:number, goalMin:number, now?:number }} p
 */
export function dailyReminderDue({ enabled, time, minutes, goalMin, now = Date.now() }) {
  if (!enabled || !(goalMin > 0) || minutes >= goalMin || !isValidTime(time)) return false;
  const d = new Date(now);
  const [h, m] = time.split(':').map(Number);
  return d.getHours() * 60 + d.getMinutes() >= h * 60 + m;
}

/** Comprehension (0..100 %) of reading runs over time. Repeated texts and assisted runs are excluded. */
export function comprehensionSeries(results, exercises) {
  const reading = new Set(exercises.filter((e) => e.category === 'reading').map((e) => e.id));
  return results
    .filter((r) => reading.has(r.exerciseId) && !r.repeated && r.raw?.assisted !== true)
    .sort((a, b) => a.timestamp - b.timestamp)
    .map((r) => ({ t: r.timestamp, v: Math.round(r.raw?.comprehension * 100) }))
    .filter((p) => Number.isFinite(p.v));
}

/**
 * Training activity per local calendar day for the last `days` days, oldest first, ending today.
 * @returns {{ key:string, date:Date, minutes:number, runs:number }[]}
 */
export function activityByDay(results, days = 84, now = Date.now()) {
  const byDay = new Map();
  for (const r of results) {
    const k = dayKey(r.timestamp);
    const cur = byDay.get(k) ?? { minutes: 0, runs: 0 };
    cur.minutes += msToMinutes(r.durationMs ?? 0);
    cur.runs += 1;
    byDay.set(k, cur);
  }
  const out = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const date = new Date(now);
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() - i);
    const key = dayKey(date.getTime());
    const cur = byDay.get(key) ?? { minutes: 0, runs: 0 };
    out.push({ key, date, minutes: Math.round(cur.minutes * 10) / 10, runs: cur.runs });
  }
  return out;
}

/** Longest run of consecutive training days ever. */
export function longestStreak(results) {
  const keys = [...new Set(results.map((r) => dayKey(r.timestamp)))].sort();
  let best = 0;
  let run = 0;
  let prev = null;
  for (const k of keys) {
    const [y, m, d] = k.split('-').map(Number);
    const noon = new Date(y, m - 1, d, 12).getTime();
    run = prev !== null && Math.round((noon - prev) / DAY_MS) === 1 ? run + 1 : 1;
    prev = noon;
    best = Math.max(best, run);
  }
  return best;
}
