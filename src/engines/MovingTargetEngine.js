import { createRandom } from '@/core/useRandom.js';

/**
 * Pure path functions for moving-target exercises.
 * Each takes the time in ms and returns normalised coordinates in [-1, 1]
 * plus a scale, so they can be unit tested without a DOM.
 * @typedef {{ x:number, y:number, scale:number }} Pose
 */

/**
 * Lissajous curve: x = A sin(wt), y = B sin(2wt + phi).
 * @param {number} tMs
 * @param {{ omega:number, A?:number, B?:number, phi?:number }} p omega in rad/s
 * @returns {Pose}
 */
export function lissajous(tMs, { omega, A = 0.9, B = 0.7, phi = Math.PI / 2 }) {
  const t = tMs / 1000;
  return { x: A * Math.sin(omega * t), y: B * Math.sin(2 * omega * t + phi), scale: 1 };
}

/** Triangle wave: rises 0..half over `half` ms, then falls back to 0. Gives a direction flip without a jump. */
export function triangle(tMs, halfMs) {
  const m = ((tMs % (2 * halfMs)) + 2 * halfMs) % (2 * halfMs);
  return m < halfMs ? m : 2 * halfMs - m;
}

/**
 * Lying eight (lemniscate of Bernoulli). The direction reverses every `flipEveryMs`.
 * @param {number} tMs
 * @param {{ omega:number, A?:number, B?:number, flipEveryMs?:number }} p
 * @returns {Pose}
 */
export function lemniscate(tMs, { omega, A = 0.9, B = 0.6, flipEveryMs = 30000 }) {
  const theta = (omega * triangle(tMs, flipEveryMs)) / 1000;
  const s = Math.sin(theta);
  const c = Math.cos(theta);
  const den = 1 + s * s;
  const yMax = 0.35355; // max of sin*cos/(1+sin^2)
  return { x: (A * c) / den, y: (B * s * c) / den / yMax, scale: 1 };
}

/**
 * Breathing scale for focus shifts: 20% to 150% in `periodMs/2` each way.
 * @param {number} tMs
 * @param {{ periodMs?:number, min?:number, max?:number }} [p]
 * @returns {Pose}
 */
export function breathing(tMs, { periodMs = 8000, min = 0.2, max = 1.5 } = {}) {
  const phase = (1 - Math.cos((2 * Math.PI * tMs) / periodMs)) / 2;
  return { x: 0, y: 0, scale: min + (max - min) * phase };
}

/**
 * Saccade jumps: the target alternates left and right at a fixed interval.
 * @param {number} count
 * @param {number} seed
 * @returns {{ x:number, y:number, letter:string }[]}
 */
export function saccadeJumps(count, seed) {
  const r = createRandom(seed);
  const vowels = 'AEIOU';
  const consonants = 'BDFGHKLMNPRSTW';
  return Array.from({ length: count }, (_, i) => ({
    x: i % 2 === 0 ? -0.8 : 0.8,
    y: (r.next() - 0.5) * 0.5,
    letter: r.chance(0.35) ? r.pick(vowels.split('')) : r.pick(consonants.split('')),
  }));
}

export const countVowels = (jumps) => jumps.filter((j) => 'AEIOU'.includes(j.letter)).length;

/** Accuracy of a counted answer: 1 when exact, falls by the relative error. */
export function countAccuracy(actual, entered) {
  if (!Number.isFinite(entered)) return 0;
  return Math.max(0, 1 - Math.abs(actual - entered) / Math.max(actual, 1));
}

/**
 * Plan the moments when the target changes colour and shape ("attention checks").
 * @param {number} seed
 * @param {number} durationMs
 * @param {number} count
 * @param {{ marginMs?:number, windowMs?:number, minGapMs?:number }} [o]
 * @returns {number[]} start times in ms, ascending
 */
export function attentionEvents(seed, durationMs, count, { marginMs = 4000, windowMs = 1500, minGapMs = 3000 } = {}) {
  const r = createRandom(seed);
  const usable = durationMs - 2 * marginMs - windowMs;
  const seg = usable / count;
  return Array.from({ length: count }, (_, i) => marginMs + i * seg + r.next() * Math.max(0, seg - minGapMs));
}

/**
 * Match key presses to attention events.
 * @param {number[]} events
 * @param {number[]} presses times in ms
 * @param {number} [windowMs]
 */
export function scoreAttention(events, presses, windowMs = 1500) {
  const hit = new Set();
  let falsePresses = 0;
  for (const p of [...presses].sort((a, b) => a - b)) {
    const i = events.findIndex((e, k) => !hit.has(k) && p >= e && p < e + windowMs);
    if (i >= 0) hit.add(i); else falsePresses += 1;
  }
  return { hits: hit.size, total: events.length, falsePresses, hitRate: events.length ? hit.size / events.length : 0 };
}
