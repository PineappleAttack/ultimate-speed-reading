import { createRandom } from '@/core/useRandom.js';

/**
 * Pure logic for the two active eye-jump exercises:
 * E20 line return sprint (the sweep from the end of one line to the start of the next)
 * and E21 jump targets (tap a target where it appears, on the first jump).
 */

const CONSONANTS = 'BDFGHKLMNPRSTVZ';
const VOWELS = 'AEIOU';

/** A pronounceable three-letter code (consonant, vowel, consonant): language-neutral, quick to read. */
export function makeCode(r) {
  return r.pick([...CONSONANTS]) + r.pick([...VOWELS]) + r.pick([...CONSONANTS]);
}

/**
 * Codes that differ from `code` in exactly one letter, so the answer needs a real look.
 * @param {string} code
 * @param {number} count
 * @param {ReturnType<typeof createRandom>} r
 */
export function codeVariants(code, count, r) {
  const out = new Set();
  let guard = 0;
  while (out.size < count && guard < 200) {
    guard += 1;
    const pos = r.int(0, code.length - 1);
    const pool = pos === 1 ? VOWELS : CONSONANTS;
    const letter = r.pick([...pool]);
    if (letter === code[pos]) continue;
    out.add(code.slice(0, pos) + letter + code.slice(pos + 1));
  }
  return [...out];
}

/** Word lengths (in letters) for one filler line of the pseudo page. */
export function fillerLine(r, words = 7) {
  return Array.from({ length: words }, () => r.int(2, 9));
}

/**
 * Trials for the line return sprint. Each trial fixates the end of line `line`
 * and shows a code at the start of line `line + 1`.
 * @param {number} seed
 * @param {{ trials:number, lines:number, choices?:number }} o
 * @returns {{ trials:{ line:number, code:string, options:string[], waitMs:number }[], page:number[][] }}
 */
export function buildReturnTrials(seed, { trials, lines, choices = 4 }) {
  const r = createRandom(seed);
  const page = Array.from({ length: lines }, () => fillerLine(r));
  const out = [];
  for (let i = 0; i < trials; i++) {
    let code;
    do { code = makeCode(r); } while (code === out.at(-1)?.code);
    const options = r.shuffle([code, ...codeVariants(code, choices - 1, r)]);
    // The pause at the line end varies, so the jump cannot be timed in advance.
    out.push({ line: i % (lines - 1), code, options, waitMs: r.int(700, 1300) });
  }
  return { trials: out, page };
}

/**
 * Target positions for the jump-target task, as fractions of the stage (0..1),
 * kept inside a margin and at least `minJump` away from the previous target.
 * @param {number} seed
 * @param {{ targets:number, margin?:number, minJump?:number }} o
 * @returns {{ x:number, y:number }[]}
 */
export function buildJumpTargets(seed, { targets, margin = 0.08, minJump = 0.35 }) {
  const r = createRandom(seed);
  const span = 1 - 2 * margin;
  const out = [];
  for (let i = 0; i < targets; i++) {
    let p;
    let guard = 0;
    do {
      p = { x: margin + r.next() * span, y: margin + r.next() * span };
      guard += 1;
    } while (out.length && Math.hypot(p.x - out.at(-1).x, p.y - out.at(-1).y) < minJump && guard < 100);
    out.push(p);
  }
  return out;
}

/**
 * Judge one tap. `dx`, `dy` are pixels from the target centre.
 * Precision is 1 at the centre and falls to 0 at the edge.
 * @returns {{ hit:boolean, precision:number }}
 */
export function judgeTap(dx, dy, radius) {
  const d = Math.hypot(dx, dy);
  if (!(radius > 0) || d > radius) return { hit: false, precision: 0 };
  return { hit: true, precision: 1 - d / radius };
}

/**
 * Sum up the jump-target run. A target that timed out counts as a miss.
 * @param {{ hit:boolean, precision?:number, ms?:number }[]} results
 * @param {number} total
 */
export function summarizeTargets(results, total) {
  const hits = results.filter((x) => x.hit);
  const mean = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);
  return {
    hits: hits.length,
    total,
    accuracy: total > 0 ? hits.length / total : 0,
    meanMs: Math.round(mean(hits.map((x) => x.ms ?? 0))),
    precision: mean(hits.map((x) => x.precision ?? 0)),
  };
}
