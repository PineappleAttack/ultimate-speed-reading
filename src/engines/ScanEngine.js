import { createRandom } from '@/core/useRandom.js';

/**
 * Pure helpers for the three newer eye exercises:
 * E9 search field (eye movement), E10 steady gaze (fixation), E11 ring span (peripheral vision).
 */

/** Look-alike letters: the distractors share most strokes with the target. */
const LOOKALIKES = { E: 'FLTI', F: 'ELPT', O: 'QCDG', Q: 'OCDG', B: 'RPDE', P: 'RBFD' };

/**
 * A field of letters with exactly `targets` copies of the target letter.
 * @param {number} seed
 * @param {{ rows:number, cols:number, targets:number }} cfg
 * @returns {{ target:string, cells:string[][], count:number }}
 */
export function buildSearchField(seed, { rows, cols, targets }) {
  const r = createRandom(seed);
  const target = r.pick(Object.keys(LOOKALIKES));
  const distractors = LOOKALIKES[target].split('');
  const total = rows * cols;
  const count = Math.min(targets, total);
  const flat = r.shuffle([
    ...Array.from({ length: count }, () => target),
    ...Array.from({ length: total - count }, () => r.pick(distractors)),
  ]);
  const cells = Array.from({ length: rows }, (_, i) => flat.slice(i * cols, (i + 1) * cols));
  return { target, cells, count };
}

/** Number of target letters in a field (independent check of `count`). */
export const countTargets = (cells, target) => cells.flat().filter((c) => c === target).length;

/**
 * A stream of single digits for the steady-gaze task. Two equal digits never follow each other,
 * so every step is a visible change.
 * @param {number} seed
 * @param {{ items:number, targetRate?:number }} cfg
 * @returns {{ target:number, digits:number[], count:number }}
 */
export function buildFixationStream(seed, { items, targetRate = 0.22 }) {
  const r = createRandom(seed);
  const target = r.int(2, 8);
  const digits = [];
  for (let i = 0; i < items; i += 1) {
    const prev = digits.at(-1);
    let d;
    if (r.chance(targetRate) && prev !== target) d = target;
    else do { d = r.int(1, 9); } while (d === prev || d === target);
    digits.push(d);
  }
  return { target, digits, count: digits.filter((d) => d === target).length };
}

/** Eight positions on a ring, clockwise from the top. */
export const RING_POSITIONS = 8;

/**
 * Normalised position of ring slot `i` (0 = top, clockwise), radius in [0, 1].
 * @param {number} i
 * @param {number} [radius]
 */
export function ringPosition(i, radius = 1) {
  const a = (2 * Math.PI * i) / RING_POSITIONS;
  return { x: Math.sin(a) * radius, y: -Math.cos(a) * radius };
}

/**
 * Which ring slots light up in each trial.
 * @param {number} seed
 * @param {{ trials:number, dots:number }} cfg
 * @returns {number[][]} sorted slot indices per trial
 */
export function buildRingTrials(seed, { trials, dots }) {
  const r = createRandom(seed);
  const slots = Array.from({ length: RING_POSITIONS }, (_, i) => i);
  return Array.from({ length: trials }, () => r.shuffle(slots).slice(0, dots).sort((a, b) => a - b));
}

/**
 * Score one chosen set against the lit set. Wrong picks cost a hit, so tapping everything
 * or guessing scores 0 and the result is chance-corrected.
 * @param {number[]} lit
 * @param {number[]} chosen
 * @returns {{ hits:number, falsePicks:number, score:number }} score in 0..1
 */
export function scoreSetRecall(lit, chosen) {
  const set = new Set(lit);
  const picks = new Set(chosen);
  const hits = [...picks].filter((c) => set.has(c)).length;
  const falsePicks = picks.size - hits;
  return { hits, falsePicks, score: lit.length ? Math.max(0, (hits - falsePicks) / lit.length) : 0 };
}

/** Mean of trial scores, 0 when there are none. */
export const meanScore = (scores) => (scores.length ? scores.reduce((s, x) => s + x, 0) / scores.length : 0);
