import { createRandom } from '@/core/useRandom.js';

/**
 * Schulte table logic: numbers 1..n*n shuffled on an n x n grid, click them in order.
 * @param {number} size grid edge (3..5)
 * @param {number} seed
 */
export function createSchulte(size, seed) {
  const rnd = createRandom(seed);
  const cells = rnd.shuffle(Array.from({ length: size * size }, (_, i) => i + 1));
  let next = 1;
  let errors = 0;
  return {
    cells,
    size,
    get next() { return next; },
    get errors() { return errors; },
    get done() { return next > size * size; },
    /** @returns {'ok'|'wrong'|'done'} */
    click(value) {
      if (next > size * size) return 'done';
      if (value === next) { next += 1; return 'ok'; }
      errors += 1;
      return 'wrong';
    },
  };
}

const SYMBOLS = ['●', '■', '▲', '◆', '★', '♥', '♣', '♠', '☀', '☂', '☎', '✿', '⚑', '♫', '✈', '⚓', '☕', '✂'];
export const MEMORY_SYMBOLS = SYMBOLS;

/**
 * Memory pairs logic. Moves count every second card turned. The best possible
 * result is one move per pair.
 * @param {number} rows
 * @param {number} cols
 * @param {number} seed
 */
export function createMemory(rows, cols, seed) {
  const pairs = (rows * cols) / 2;
  if (!Number.isInteger(pairs) || pairs > SYMBOLS.length) throw new RangeError('unsupported board size');
  const rnd = createRandom(seed);
  const cards = rnd.shuffle(SYMBOLS.slice(0, pairs).flatMap((s) => [s, s]));
  const matched = new Set();
  let first = null;
  let pending = null; // two cards turned that do not match
  let moves = 0;
  return {
    cards, pairs,
    get moves() { return moves; },
    get optimum() { return pairs; },
    get done() { return matched.size === cards.length; },
    isMatched: (i) => matched.has(i),
    get first() { return first; },
    get pending() { return pending; },
    /** @returns {{ type:'first'|'match'|'miss'|'ignored', pair?:number[] }} */
    flip(i) {
      if (pending || matched.has(i) || i === first) return { type: 'ignored' };
      if (first === null) { first = i; return { type: 'first' }; }
      moves += 1;
      const pair = [first, i];
      if (cards[first] === cards[i]) {
        matched.add(first); matched.add(i); first = null;
        return { type: 'match', pair };
      }
      pending = pair; first = null;
      return { type: 'miss', pair };
    },
    /** Turn the two mismatched cards face down again. */
    resolveMiss() { pending = null; },
  };
}
