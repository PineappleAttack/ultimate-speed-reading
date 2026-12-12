export const LIX_REF = 40;

/** @param {number} words @param {number} ms */
export function rawWpm(words, ms) {
  return ms > 0 ? (words / ms) * 60000 : 0;
}

/** Standard words per minute: 6 characters (with spaces) count as one word. */
export function standardWpm(chars, ms) {
  return ms > 0 ? (chars / 6 / ms) * 60000 : 0;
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
  return 60000 / wpm;
}
