import { createRandom } from '@/core/useRandom.js';

/**
 * Span staircase: +1 after a correct recall, a session ends after two failures in a row.
 * The span after a failure drops by one (min start), so a lucky miss does not end the session.
 * @param {{ start:number, seed:number, symbols:()=>string, maxSpan?:number, noRepeat?:boolean }} cfg
 */
export function createSpanSession({ start, seed, symbols, maxSpan = 14, noRepeat = false }) {
  const rnd = createRandom(seed);
  let span = start;
  let best = 0;
  let failsInRow = 0;
  let trials = 0;
  let correctTrials = 0;
  let over = false;

  const draw = () => {
    const pool = symbols().split('');
    const out = [];
    while (out.length < span) {
      const c = rnd.pick(pool);
      if (!(noRepeat && out.at(-1) === c)) out.push(c);
    }
    return out;
  };
  let current = draw();

  return {
    get span() { return span; },
    get sequence() { return current; },
    get best() { return best; },
    get trials() { return trials; },
    get correctTrials() { return correctTrials; },
    get over() { return over; },
    /**
     * Submit a recall attempt.
     * @param {string[]} answer
     * @param {boolean} [backward] expect the reversed order
     * @returns {boolean} correct
     */
    submit(answer, backward = false) {
      trials += 1;
      const expected = backward ? [...current].reverse() : current;
      const ok = answer.length === expected.length && answer.every((a, i) => a === expected[i]);
      if (ok) {
        correctTrials += 1; failsInRow = 0; best = Math.max(best, span);
        if (span >= maxSpan) over = true; else span += 1;
      } else {
        failsInRow += 1;
        if (failsInRow >= 2) over = true;
        else span = Math.max(start, span - 1);
      }
      if (!over) current = draw();
      return ok;
    },
  };
}

export const digits = () => '123456789';
