import { watch } from 'vue';

/**
 * Speed regulator for eye exercises with motion or timing.
 * The factor multiplies the pace: 0.7 = 30 % slower, 1.25 = 25 % faster.
 * Fast is capped on purpose: with it, nothing changes more often than ~2.5 times a second,
 * far below the 3 per second photosensitivity limit (see MIN_STEP_MS).
 */
export const EYE_SPEEDS = Object.freeze({ slow: 0.7, normal: 1, fast: 1.25 });
export const EYE_SPEED_KEYS = Object.freeze(Object.keys(EYE_SPEEDS));
export const DEFAULT_EYE_SPEED = 'normal';

/** A shown item is never sped up below this duration (3 changes per second would be 333 ms). */
export const MIN_STEP_MS = 400;

/** A speed key that is not known falls back to normal. */
export function normalizeEyeSpeed(key) {
  return EYE_SPEED_KEYS.includes(key) ? key : DEFAULT_EYE_SPEED;
}

/**
 * The factor really used. With reduced motion, fast is not allowed: those users keep the calmer pace.
 * @param {string} key slow | normal | fast
 * @param {boolean} [reducedMotion]
 */
export function speedFactor(key, reducedMotion = false) {
  const f = EYE_SPEEDS[normalizeEyeSpeed(key)];
  return reducedMotion ? Math.min(f, 1) : f;
}

/**
 * Divide a duration by `divisor` (a speed-up), but never shorten it below MIN_STEP_MS.
 * A duration that is already shorter than the floor is only ever scaled by the plain division
 * when slowing down, so slowing down always works.
 */
export function scaleMs(ms, divisor) {
  if (divisor <= 1) return ms / divisor;
  return Math.max(Math.min(ms, MIN_STEP_MS), ms / divisor);
}

/** Keep a clock or scheduler in step with the `speed` prop of an exercise component. */
export function bindSpeed(props, ...targets) {
  const apply = () => targets.forEach((t) => t.setRate(props.speed ?? 1));
  apply();
  watch(() => props.speed, apply);
}

/**
 * Remembers the slowest and fastest speed used during a run.
 * A run that was ever slower than normal is "assisted": it does not move the level
 * and does not count towards best scores or category averages.
 */
export function createSpeedLog(start = 1) {
  let min = start;
  let max = start;
  return {
    note(f) { min = Math.min(min, f); max = Math.max(max, f); },
    reset(f) { min = f; max = f; },
    get min() { return min; },
    get max() { return max; },
    summary() { return { speedMin: min, speedMax: max, assisted: min < 1 }; },
  };
}

/** Is a stored run an assisted (slowed) one? Old runs have no flag and count normally. */
export const isAssisted = (rec) => rec?.raw?.assisted === true;
