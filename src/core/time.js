/** Shared time constants and calendar helpers. */

export const MS_PER_SECOND = 1000;
export const MS_PER_MINUTE = 60 * MS_PER_SECOND;
export const DAY_MS = 24 * 60 * MS_PER_MINUTE;

/** Milliseconds to minutes (fractional). */
export const msToMinutes = (ms) => ms / MS_PER_MINUTE;

/** Local calendar day as `YYYY-MM-DD`. */
export function dayKey(timestamp) {
  const d = new Date(timestamp);
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${month}-${day}`;
}

/** Sum of `durationMs` over results, in minutes. */
export const totalMinutes = (results) => msToMinutes(results.reduce((sum, r) => sum + r.durationMs, 0));
