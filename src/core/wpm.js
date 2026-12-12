import { MS_PER_MINUTE } from './time.js';

export const LIX_REF = 40;
/** Characters (with spaces) that count as one word in standard WPM. */
export const CHARS_PER_STANDARD_WORD = 6;

/** @param {number} words @param {number} ms */
export function rawWpm(words, ms) {
  return ms > 0 ? (words / ms) * MS_PER_MINUTE : 0;
}

/** Standard words per minute: `CHARS_PER_STANDARD_WORD` characters (with spaces) count as one word. */
export function standardWpm(chars, ms) {
  return ms > 0 ? (chars / CHARS_PER_STANDARD_WORD / ms) * MS_PER_MINUTE : 0;
}

/** WPM normalised by text difficulty (main KPI). Harder text (higher LIX) counts for more. */
export function transferWpm(chars, ms, textLix) {
  if (!textLix) return 0;
  return standardWpm(chars, ms) * (textLix / LIX_REF);
}

/** @param {number} transfer @param {number} comprehension 0..1 */
export function effectiveWpm(transfer, comprehension) {
  return transfer * comprehension;
}

/** Interval per word in ms for a given WPM. */
export function msPerWord(wpm) {
  return MS_PER_MINUTE / wpm;
}
