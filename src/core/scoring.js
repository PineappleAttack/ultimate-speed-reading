/** @param {number} lo @param {number} hi @param {number} v */
export const clamp = (lo, hi, v) => Math.min(hi, Math.max(lo, v));

/**
 * Progress score 0..100 from absolute anchors, independent of level.
 * Works in both directions (e.g. a lower time can be better).
 * @param {number} raw
 * @param {{ zero: number, hundred: number }} anchors
 */
export function progressScore(raw, anchors) {
  const { zero, hundred } = anchors;
  if (zero === hundred) return 0;
  return Math.round(clamp(0, 100, ((raw - zero) / (hundred - zero)) * 100));
}

/** Anchor table (3.6.1). Recalibrated after the MVP user test. */
export const ANCHORS = {
  r1: { zero: 150, hundred: 600 },
  reading: { zero: 150, hundred: 800 },
  e1: { zero: 90, hundred: 20 },
  attention: { zero: 0.5, hundred: 1 },
  e5: { zero: 0.25, hundred: 0.95 },
  e6: { zero: 0.25, hundred: 1 },
  m1: { zero: 3, hundred: 10 },
  m2: { zero: 0, hundred: 18 },
  m3: { zero: 3, hundred: 1.2 },
  m4: { zero: 0, hundred: 3 },
  span: { zero: 2, hundred: 9 },
  accuracy: { zero: 0, hundred: 1 },
};

/** Comprehension thresholds. */
export const COMPREHENSION_PASS = 0.7;
export const COMPREHENSION_FAIL = 0.5;
