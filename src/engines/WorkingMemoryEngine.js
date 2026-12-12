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

const NAMES_DE = [
  'Anna', 'Ben', 'Clara', 'David', 'Elena', 'Felix', 'Greta', 'Hans', 'Ida', 'Jonas', 'Katja', 'Lukas',
  'Mia', 'Nils', 'Olga', 'Paul', 'Rita', 'Simon', 'Tina', 'Uwe',
];
const NAMES_EN = [
  'Anna', 'Ben', 'Clara', 'David', 'Emma', 'Frank', 'Grace', 'Henry', 'Ivy', 'Jack', 'Kate', 'Liam',
  'Mia', 'Noah', 'Olivia', 'Paul', 'Rose', 'Sam', 'Tina', 'Victor',
];
const NAMES = { de: NAMES_DE, en: NAMES_EN };

/**
 * Pairs of a first name and a two-digit number. Names and numbers are unique.
 * @param {number} seed
 * @param {number} count
 * @returns {{ name:string, number:number }[]}
 */
export function buildAssociations(seed, count, lang = 'de') {
  const r = createRandom(seed);
  const names = r.shuffle(NAMES[lang] ?? NAMES_DE).slice(0, count);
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

const BOX_NAMES = ['A', 'B', 'C', 'D'];

/**
 * Updating task (M12): boxes hold numbers, then a series of changes is announced.
 * Values stay between 0 and 20 so no sum is negative.
 * @param {number} seed
 * @param {{ boxes:number, updates:number }} cfg
 * @returns {{ names:string[], start:number[], updates:{ box:number, delta:number }[], final:number[] }}
 */
export function buildUpdating(seed, { boxes, updates }) {
  const r = createRandom(seed);
  const start = Array.from({ length: boxes }, () => r.int(2, 9));
  const values = [...start];
  const list = [];
  for (let i = 0; i < updates; i += 1) {
    let box;
    do { box = r.int(0, boxes - 1); } while (box === list.at(-1)?.box);
    const options = [-4, -3, -2, -1, 1, 2, 3, 4].filter((d) => values[box] + d >= 0 && values[box] + d <= 20);
    const delta = r.pick(options);
    values[box] += delta;
    list.push({ box, delta });
  }
  return { names: BOX_NAMES.slice(0, boxes), start, updates: list, final: values };
}

/** @param {number[]} final @param {(string|number|null|undefined)[]} entered */
export function scoreUpdating(final, entered) {
  const correct = final.filter((v, i) => Number.parseInt(String(entered[i] ?? ''), 10) === v).length;
  return { correct, total: final.length };
}

const OBJECTS_DE = [
  'Apfel', 'Brille', 'Kerze', 'Schlüssel', 'Tasse', 'Uhr', 'Buch', 'Lampe', 'Schere', 'Stift', 'Schuh', 'Ball',
  'Hammer', 'Mütze', 'Gabel', 'Kamm',
];
const OBJECTS_EN = [
  'Apple', 'Glasses', 'Candle', 'Key', 'Cup', 'Clock', 'Book', 'Lamp', 'Scissors', 'Pen', 'Shoe', 'Ball',
  'Hammer', 'Hat', 'Fork', 'Comb',
];
const OBJECTS = { de: OBJECTS_DE, en: OBJECTS_EN };

/**
 * Objects placed on distinct cells of a grid (M13).
 * @param {number} seed
 * @param {{ rows:number, cols:number, objects:number }} cfg
 * @returns {{ name:string, cell:number }[]}
 */
export function buildPlacements(seed, { rows, cols, objects }, lang = 'de') {
  const r = createRandom(seed);
  const names = r.shuffle(OBJECTS[lang] ?? OBJECTS_DE).slice(0, objects);
  const cells = r.shuffle(Array.from({ length: rows * cols }, (_, i) => i)).slice(0, objects);
  return names.map((name, i) => ({ name, cell: cells[i] }));
}

const WORDS_DE = [
  'Brücke', 'Wolke', 'Garten', 'Fenster', 'Pferd', 'Zucker', 'Spiegel', 'Insel', 'Wagen', 'Kirche', 'Teller', 'Hafen',
  'Nebel', 'Löwe', 'Salat', 'Turm', 'Wiese', 'Anker', 'Fisch', 'Trommel',
];
const WORDS_EN = [
  'Bridge', 'Cloud', 'Garden', 'Window', 'Horse', 'Sugar', 'Mirror', 'Island', 'Wagon', 'Church', 'Plate', 'Harbour',
  'Fog', 'Lion', 'Salad', 'Tower', 'Meadow', 'Anchor', 'Fish', 'Drum',
];
const WORDS = { de: WORDS_DE, en: WORDS_EN };

/**
 * A list to remember in order, and the order in which it is shown for answering (M14).
 * @param {number} seed
 * @param {number} count
 * @returns {{ words:string[], shuffled:string[] }}
 */
export function buildOrderList(seed, count, lang = 'de') {
  const r = createRandom(seed);
  const words = r.shuffle(WORDS[lang] ?? WORDS_DE).slice(0, count);
  let shuffled = r.shuffle(words);
  if (count > 1 && shuffled.every((w, i) => w === words[i])) shuffled = [...shuffled.slice(1), shuffled[0]];
  return { words, shuffled };
}

/**
 * Pairwise order accuracy (normalised Kendall): the share of word pairs the person put in
 * the right relative order. A random order gives about 0.5, a perfect one gives 1.
 * @param {string[]} words correct order
 * @param {string[]} answer the person's order, may be incomplete
 */
export function scoreOrder(words, answer) {
  const pos = new Map(answer.map((w, i) => [w, i]));
  let right = 0;
  let pairs = 0;
  for (let i = 0; i < words.length; i += 1) {
    for (let j = i + 1; j < words.length; j += 1) {
      pairs += 1;
      if (pos.has(words[i]) && pos.has(words[j]) && pos.get(words[i]) < pos.get(words[j])) right += 1;
    }
  }
  return { right, pairs, accuracy: pairs ? right / pairs : 0 };
}
