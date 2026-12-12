import { COMPREHENSION_FAIL, COMPREHENSION_PASS } from './scoring.js';

/**
 * Staircase: passed 2x in a row -> level +1, failed 2x in a row -> level -1.
 * @param {{ level:number, streak:number }} state streak > 0 passes in a row, < 0 fails in a row
 * @param {boolean} passed
 * @param {{ min:number, max:number }} bounds
 * @returns {{ level:number, streak:number, change: -1|0|1 }}
 */
export function stepStaircase(state, passed, bounds) {
  let streak = passed ? Math.max(state.streak, 0) + 1 : Math.min(state.streak, 0) - 1;
  let level = state.level;
  let change = 0;
  if (streak >= 2 && level < bounds.max) {
    level += 1; change = 1; streak = 0;
  } else if (streak <= -2 && level > bounds.min) {
    level -= 1; change = -1; streak = 0;
  } else if (Math.abs(streak) >= 2) {
    streak = 0;
  }
  return { level, streak, change };
}

/** Reading level n = 150 + n * 25 WPM. */
export const readingWpmForLevel = (n) => 150 + n * 25;

/**
 * Reading criterion: average comprehension of the last 3 runs at this level.
 * @param {number[]} recent comprehension 0..1 of earlier runs at this level, newest last
 * @param {number} current comprehension of this run
 * @returns {{ avg:number, passed:boolean, failed:boolean }}
 */
export function readingVerdict(recent, current) {
  const last = [...recent, current].slice(-3);
  const avg = last.reduce((s, x) => s + x, 0) / last.length;
  return { avg, passed: avg >= COMPREHENSION_PASS, failed: avg < COMPREHENSION_FAIL };
}
