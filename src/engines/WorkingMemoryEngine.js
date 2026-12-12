import { createRandom } from '@/core/useRandom.js';
import { scoreSetRecall, meanScore } from '@/engines/ScanEngine.js';

/**
 * Pure helpers for the three newer memory exercises:
 * M9 calculate and remember (operation span), M10 names and numbers (paired associates),
 * M11 pattern grid (visual matrix memory).
 */

const LETTERS = 'BDFGHKLMNPRSTZ'.split('');

/**
 * One true or false sum, e.g. "7 × 3 − 4 = 17".
 * @param {ReturnType<typeof createRandom>} r
 * @returns {{ text:string, correct:boolean }}
 */
export function makeEquation(r) {
  const a = r.int(2, 9);
  const b = r.int(2, 9);
  const c = r.int(1, 9);
  const form = r.int(0, 2);
  let value;
  let text;
  if (form === 0) { value = a + b - c; text = `${a} + ${b} − ${c}`; }
  else if (form === 1) { value = a * b - c; text = `${a} × ${b} − ${c}`; }
  else { value = a * b + c; text = `${a} × ${b} + ${c}`; }
  const correct = r.chance(0.5);
  const shown = correct ? value : value + (r.chance(0.5) ? 1 : -1) * r.int(1, 2);
  return { text: `${text} = ${shown}`, correct };
}

/**
 * Sets for the operation span. Each set has as many items as its size, each item is
 * one sum plus one letter to remember. Letters in a set are all different.
 * @param {number} seed
 * @param {number[]} sizes
 * @returns {{ items:{ equation:{ text:string, correct:boolean }, letter:string }[] }[]}
 */
export function buildOperationSets(seed, sizes) {
  const r = createRandom(seed);
  return sizes.map((size) => {
    const letters = r.shuffle(LETTERS).slice(0, size);
    return { items: letters.map((letter) => ({ equation: makeEquation(r), letter })) };
  });
}

/**
 * Serial recall: a letter only counts at its own position. Case and spaces are ignored.
 * @param {string[]} target
 * @param {string} typed
 * @returns {{ correct:number, total:number }}
 */
export function scoreSerialRecall(target, typed) {
  const got = typed.toUpperCase().replace(/[^A-Z]/g, '').split('');
  return { correct: target.filter((c, i) => got[i] === c).length, total: target.length };
}

const NAMES = [
  'Anna', 'Ben', 'Clara', 'David', 'Elena', 'Felix', 'Greta', 'Hans', 'Ida', 'Jonas', 'Katja', 'Lukas',
  'Mia', 'Nils', 'Olga', 'Paul', 'Rita', 'Simon', 'Tina', 'Uwe',
];

/**
 * Pairs of a first name and a two-digit number. Names and numbers are unique.
 * @param {number} seed
 * @param {number} count
 * @returns {{ name:string, number:number }[]}
 */
export function buildAssociations(seed, count) {
  const r = createRandom(seed);
  const names = r.shuffle(NAMES).slice(0, count);
  const numbers = new Set();
  while (numbers.size < count) numbers.add(r.int(11, 98));
  return names.map((name, i) => ({ name, number: [...numbers][i] }));
}

/** Order in which the names are asked, never the order they were studied in (if more than one). */
export function askOrder(seed, count) {
  const r = createRandom(seed ^ 0x9e3779b9);
  const idx = Array.from({ length: count }, (_, i) => i);
  if (count < 2) return idx;
  let out = r.shuffle(idx);
  if (out.every((v, i) => v === i)) out = [...out.slice(1), out[0]];
  return out;
}

/**
 * @param {{ name:string, number:number }[]} pairs
 * @param {Record<string, string|number|null|undefined>} answers by name
 * @returns {{ correct:number, total:number }}
 */
export function scoreAssociations(pairs, answers) {
  const correct = pairs.filter((p) => Number.parseInt(String(answers[p.name] ?? ''), 10) === p.number).length;
  return { correct, total: pairs.length };
}

/**
 * Filled cells of a square grid for each round.
 * @param {number} seed
 * @param {{ rounds:number, size:number, cells:number }} cfg
 * @returns {number[][]} sorted cell indices (row * size + col) per round
 */
export function buildPatterns(seed, { rounds, size, cells }) {
  const r = createRandom(seed);
  const all = Array.from({ length: size * size }, (_, i) => i);
  return Array.from({ length: rounds }, () => r.shuffle(all).slice(0, cells).sort((a, b) => a - b));
}

export { scoreSetRecall as scorePattern, meanScore };
