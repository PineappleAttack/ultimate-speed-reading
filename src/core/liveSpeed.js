import { clamp } from './scoring.js';

/** Live speed control for reading exercises (arrow keys and on-screen buttons). */
export const SPEED_STEP = 25;
export const SPEED_MIN = 100;
export const SPEED_MAX = 1200;

/** @param {number} wpm @param {number} dir +1 or -1 @param {number} [max] upper limit (default SPEED_MAX) */
export function stepSpeed(wpm, dir, max = SPEED_MAX) {
  return clamp(SPEED_MIN, max, wpm + dir * SPEED_STEP);
}

/**
 * Remaining durations rescaled from the planned speed to the current one.
 * @param {number[]} durations planned at `baseWpm`
 * @param {number} from first item index
 * @param {number} baseWpm
 * @param {number} wpm
 */
export function rescaleDurations(durations, from, baseWpm, wpm) {
  return durations.slice(from).map((d) => Math.max(1, Math.round((d * baseWpm) / wpm)));
}

/**
 * Tracks which speed each word was shown at, so the reported training WPM is the
 * time-weighted average (words / total time), not the speed the run started at.
 */
export function createSpeedTracker() {
  let words = 0;
  let minutes = 0;
  let changes = 0;
  let last = null;
  return {
    record(w, wpm) {
      words += w;
      minutes += w / wpm;
      if (last !== null && last !== wpm) changes += 1;
      last = wpm;
    },
    average(fallback) { return minutes > 0 ? Math.round(words / minutes) : fallback; },
    get changes() { return changes; },
  };
}
