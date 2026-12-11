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
