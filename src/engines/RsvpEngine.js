import { tokens, chunk } from '@/core/text.js';
import { msPerWord } from '@/core/wpm.js';

/**
 * Build a fixed presentation schedule for RSVP-style exercises.
 * Pauses at punctuation are added on top of the base interval.
 * @param {string} text
 * @param {{ wpm:number, chunkSize?:number, clausePause?:number, sentencePause?:number, paragraphPause?:number }} cfg
 * @returns {{ items: { text:string, words:number }[], durations:number[], totalMs:number }}
 */
export function buildRsvpSchedule(text, cfg) {
  const items = chunk(tokens(text), cfg.chunkSize ?? 1);
  const durations = pauseDurations(items, cfg);
  return { items, durations, totalMs: durations.reduce((a, b) => a + b, 0) };
}

/**
 * How long each chunk stays: base time per word plus pauses at clause, sentence and paragraph ends.
 * @param {{ words:number, endsSentence:boolean, endsClause:boolean, paragraphEnd:boolean }[]} items
 * @param {{ wpm:number, clausePause?:number, sentencePause?:number, paragraphPause?:number }} cfg
 * @returns {number[]}
 */
export function pauseDurations(items, cfg) {
  const { wpm, clausePause = 0.4, sentencePause = 0.9, paragraphPause = 1.4 } = cfg;
  const base = msPerWord(wpm);
  return items.map((c) => {
    let d = base * c.words;
    if (c.paragraphEnd) d += base * paragraphPause;
    else if (c.endsSentence) d += base * sentencePause;
    else if (c.endsClause) d += base * clausePause;
    return Math.round(d);
  });
}
