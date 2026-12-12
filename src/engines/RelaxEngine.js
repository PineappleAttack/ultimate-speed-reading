/**
 * Pure helpers for the screen-based eye relaxation breaks (E15 to E19).
 * They are inspired by classic relaxation routines (palming, swinging, shifting, blinking,
 * near and far looking). They are comfort breaks for tired eyes and make no claim to improve
 * eyesight or to correct refractive errors.
 */

export const RELAX_MODES = ['palming', 'swinging', 'shifting', 'blinking', 'nearfar'];

/** Seconds left on a countdown, never below zero. */
export function secondsLeft(elapsedMs, durationMs) {
  return Math.max(0, Math.ceil((durationMs - elapsedMs) / 1000));
}

/**
 * Horizontal swing position in -1..1. A slow sine wave, so the dot never jumps.
 * @param {number} tMs
 * @param {number} periodMs one full left-right-left cycle
 */
export function swingX(tMs, periodMs = 6000) {
  return Math.sin((2 * Math.PI * tMs) / periodMs);
}

/** Points the gaze is shifted between: left and right, then the diagonals, in a calm order. */
export const SHIFT_POINTS = [
  { x: -0.8, y: -0.6 }, { x: 0.8, y: -0.6 }, { x: 0.8, y: 0.6 }, { x: -0.8, y: 0.6 },
];

/** Index of the active shift point. One shift per holdMs, which is far below any flashing rate. */
export function shiftIndex(tMs, holdMs = 4000, n = SHIFT_POINTS.length) {
  return Math.floor(Math.max(0, tMs) / holdMs) % n;
}

/**
 * Soft blink cue. Returns the phase of a cycle and a 0..1 closeness of the "lid".
 * Cycle: open and rest, then one slow close and open. The change takes at least 600 ms in each
 * direction, so it is always well below 3 changes per second.
 * @param {number} tMs
 * @param {number} cycleMs
 */
export function blinkPhase(tMs, cycleMs = 5000) {
  const t = ((tMs % cycleMs) + cycleMs) % cycleMs;
  const blinkMs = 1400;
  const start = cycleMs - blinkMs;
  if (t < start) return { cue: 'rest', closed: 0, cycle: Math.floor(tMs / cycleMs) };
  const p = (t - start) / blinkMs;
  return { cue: 'blink', closed: (1 - Math.cos(2 * Math.PI * p)) / 2, cycle: Math.floor(tMs / cycleMs) };
}

/** Alternates between 'near' and 'far' every holdMs, starting with 'near'. */
export function nearFar(tMs, holdMs = 8000) {
  const k = Math.floor(Math.max(0, tMs) / holdMs);
  return { target: k % 2 === 0 ? 'near' : 'far', round: Math.floor(k / 2) };
}

/** Smooth 0..1 fade over fadeMs at the start and the end, so a dark screen never switches abruptly. */
export function edgeFade(tMs, durationMs, fadeMs = 1500) {
  const a = Math.min(1, Math.max(0, tMs / fadeMs));
  const b = Math.min(1, Math.max(0, (durationMs - tMs) / fadeMs));
  return Math.min(a, b);
}
