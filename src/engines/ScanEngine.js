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
 * @param {number} [slots] number of places on the ring, 8 by default
 */
export function ringPosition(i, radius = 1, slots = RING_POSITIONS) {
  const a = (2 * Math.PI * i) / slots;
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

/** Positions on the clock face used by E12 (hours 0..11, 0 at the top). */
export const CLOCK_SLOTS = 12;

/**
 * Rounds of a jumping marker on a clock face. Each jump moves 1 to 3 places, clockwise or
 * back, and never lands where it just was.
 * @param {number} seed
 * @param {{ rounds:number, jumps:number }} cfg
 * @returns {{ start:number, path:number[], end:number }[]}
 */
export function buildClockRounds(seed, { rounds, jumps }) {
  const r = createRandom(seed);
  return Array.from({ length: rounds }, () => {
    const start = r.int(0, CLOCK_SLOTS - 1);
    const path = [start];
    for (let j = 0; j < jumps; j += 1) {
      const step = r.int(1, 3) * (r.chance(0.5) ? 1 : -1);
      path.push((((path.at(-1) + step) % CLOCK_SLOTS) + CLOCK_SLOTS) % CLOCK_SLOTS);
    }
    return { start, path, end: path.at(-1) };
  });
}

/** Distance between two clock places, 0..6. */
export const clockDistance = (a, b) => {
  const d = Math.abs(a - b) % CLOCK_SLOTS;
  return Math.min(d, CLOCK_SLOTS - d);
};

/** 1 for the exact place, 0.5 for a neighbour, 0 otherwise. */
export const clockScore = (end, chosen) => (chosen === end ? 1 : clockDistance(end, chosen) === 1 ? 0.5 : 0);

export const GAP_DIRECTIONS = ['up', 'right', 'down', 'left'];

/**
 * Trials for the gap-ring task: a ring with a gap in one of four directions.
 * @param {number} seed
 * @param {number} trials
 * @returns {{ gap:string }[]} gap is one of GAP_DIRECTIONS; never the same twice in a row
 */
export function buildGapTrials(seed, trials) {
  const r = createRandom(seed);
  const out = [];
  for (let i = 0; i < trials; i += 1) {
    let gap;
    do { gap = r.pick(GAP_DIRECTIONS); } while (gap === out.at(-1)?.gap);
    out.push({ gap });
  }
  return out;
}

/**
 * Trials for the double task (E14): a central shape and one peripheral target on a spoke.
 * @param {number} seed
 * @param {{ trials:number }} cfg
 * @returns {{ shape:'circle'|'square', slot:number }[]}
 */
export function buildDoubleTrials(seed, { trials }) {
  const r = createRandom(seed);
  return Array.from({ length: trials }, () => ({
    shape: r.chance(0.5) ? 'circle' : 'square',
    slot: r.int(0, RING_POSITIONS - 1),
  }));
}

/** One point for the central shape, one for the spoke; the trial score is their mean. */
export const scoreDouble = (trial, shape, slot) => ((shape === trial.shape ? 1 : 0) + (slot === trial.slot ? 1 : 0)) / 2;
