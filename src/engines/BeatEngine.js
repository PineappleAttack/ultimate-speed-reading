import { createRandom } from '@/core/useRandom.js';

/**
 * Plan the beats of the R6 metronome. A few of them are accented (higher pitch, filled dot);
 * the reader silently counts those while reading, which keeps the inner voice busy.
 * @param {number} totalMs length of the reading run
 * @param {number} intervalMs time between beats
 * @param {number} seed
 * @returns {{ count:number, accents:boolean[], accentCount:number }}
 */
export function planBeats(totalMs, intervalMs, seed) {
  const count = Math.max(0, Math.floor(totalMs / intervalMs));
  const want = Math.min(count, Math.max(3, Math.min(12, Math.round(count * 0.15))));
  const rnd = createRandom(seed);
  const picked = new Set();
  // Never accent the first beat or two in a row, so the count stays countable.
  const candidates = rnd.shuffle(Array.from({ length: Math.max(0, count - 1) }, (_, i) => i + 1));
  for (const i of candidates) {
    if (picked.size >= want) break;
    if (picked.has(i - 1) || picked.has(i + 1)) continue;
    picked.add(i);
  }
  const accents = Array.from({ length: count }, (_, i) => picked.has(i));
  return { count, accents, accentCount: picked.size };
}
