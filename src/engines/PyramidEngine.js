import { createRandom } from '@/core/useRandom.js';

/**
 * Blocks for the word pyramid: each block has `rows` word pairs that sit further
 * apart row by row, plus one question about a word at a given row and side.
 * @param {number} seed
 * @param {string[]} pool nouns
 * @param {{ blocks:number, rows:number }} cfg
 */
export function buildPyramid(seed, pool, { blocks, rows }) {
  const r = createRandom(seed);
  return Array.from({ length: blocks }, () => {
    const picked = r.shuffle(pool).slice(0, rows * 2);
    const rowsList = Array.from({ length: rows }, (_, i) => ({ left: picked[i * 2], right: picked[i * 2 + 1] }));
    const askRow = r.int(0, rows - 1);
    const askSide = r.chance(0.5) ? 'left' : 'right';
    const correct = rowsList[askRow][askSide];
    const distractors = r.shuffle(pool.filter((w) => !picked.includes(w))).slice(0, 3);
    return { rows: rowsList, askRow, askSide, correct, choices: r.shuffle([correct, ...distractors]) };
  });
}
