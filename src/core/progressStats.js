/** Pure helpers for the dashboard and statistics. Kept free of Vue so they are easy to test. */

import { DAY_MS } from './time.js';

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
