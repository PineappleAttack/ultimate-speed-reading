import { createRandom } from '@/core/useRandom.js';
import { fuzzyMatch, words as splitWords } from '@/core/text.js';

/** @param {number} seed @param {string[]} pool @param {number} count */
export function pickWords(seed, pool, count) {
  return createRandom(seed).shuffle(pool).slice(0, count);
}

/**
 * Free recall scoring. Every typed word can match one target only.
 * Words of 5+ letters may have one typo.
 * @param {string[]} targets
 * @param {string} typed raw text
 */
export function scoreRecall(targets, typed) {
  const words = typed.split(/[\s,;.]+/).map((w) => w.trim()).filter(Boolean);
  const free = new Set(targets.map((_, i) => i));
  let intrusions = 0;
  for (const w of words) {
    const i = [...free].find((k) => fuzzyMatch(w, targets[k]));
    if (i === undefined) intrusions += 1; else free.delete(i);
  }
  return { recalled: targets.length - free.size, total: targets.length, intrusions };
}

/**
 * Word accuracy of a typed-back sentence (M7). Order does not matter, every typed word
 * can match one target word, words of 5+ letters may have one typo.
 * @param {string} target
 * @param {string} typed
 * @returns {{ hits:number, total:number, accuracy:number, extra:number }}
 */
export function scoreSentence(target, typed) {
  const targets = splitWords(target);
  const free = new Set(targets.map((_, i) => i));
  let extra = 0;
  for (const w of splitWords(typed)) {
    const i = [...free].find((k) => fuzzyMatch(w, targets[k]));
    if (i === undefined) extra += 1; else free.delete(i);
  }
  const hits = targets.length - free.size;
  return { hits, total: targets.length, accuracy: targets.length ? hits / targets.length : 0, extra };
}
