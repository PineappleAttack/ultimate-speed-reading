/**
 * Reader model for the Lesehelfer. A text becomes a flat list of tokens (a word index is the
 * reading position, stable across window size and font) and is split into pages of about
 * 400 words, so only one page is in the DOM at a time, even for a whole book.
 */
import { tokens, chunk } from '@/core/text.js';
import { pauseDurations } from '@/engines/RsvpEngine.js';

export const MODES = ['plain', 'rsvp', 'chunks', 'pacer', 'highlight', 'column'];
export const PAGE_WORDS = 400;
/** RSVP and chunk changes above this speed need the opt-in in settings. */
export const FAST_RSVP_WPM = 600;
export const RAMP_START = 0.8;
export const RAMP_MS = 30000;

/** @param {string} mode */
export const isTimedMode = (mode) => mode !== 'plain';
/** @param {string} mode */
export const isFlashMode = (mode) => mode === 'rsvp' || mode === 'chunks';

/**
 * @param {string} text
 * @param {number} [pageWords]
 */
export function prepareText(text, pageWords = PAGE_WORDS) {
  const toks = tokens(text);
  const pages = [];
  let start = 0;
  for (let i = 0; i < toks.length; i++) {
    const last = i === toks.length - 1;
    // Break at a paragraph end once the page is full, or at a sentence end when well past it.
    const size = i - start + 1;
    if (last || (size >= pageWords && toks[i].paragraphEnd) || (size >= pageWords * 1.5 && toks[i].endsSentence) || size >= pageWords * 2.5) {
      pages.push({ start, end: i + 1 });
      start = i + 1;
    }
  }
  return { toks, pages };
}

/** Index of the page that holds token `index`. */
export function pageOf(pages, index) {
  let lo = 0; let hi = pages.length - 1;
  const idx = Math.max(0, index);
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (pages[mid].end <= idx) lo = mid + 1; else hi = mid;
  }
  return lo;
}

/** Tokens [start, end) as paragraphs of `{ i, text }` for rendering. */
export function paragraphsOf(toks, start, end) {
  const out = [[]];
  for (let i = start; i < end; i++) {
    out[out.length - 1].push({ i, text: toks[i].text });
    if (toks[i].paragraphEnd && i < end - 1) out.push([]);
  }
  return out;
}

/**
 * Presentation steps from token `from` up to `end`. Each step shows tokens [a, b).
 * @param {ReturnType<typeof tokens>} toks
 * @param {number} from
 * @param {number} end
 * @param {{ wpm:number, size:number }} cfg
 * @returns {{ steps:{ a:number, b:number, text:string, words:number }[], durations:number[] }}
 */
export function buildSteps(toks, from, end, { wpm, size }) {
  const chunks = chunk(toks.slice(from, end), size);
  let a = from;
  const steps = chunks.map((c) => {
    const step = { a, b: a + c.words, text: c.text, words: c.words };
    a += c.words;
    return step;
  });
  return { steps, durations: pauseDurations(chunks, { wpm }) };
}

/**
 * Slow the first seconds down: from 80 % of the speed up to 100 % over `RAMP_MS`.
 * @param {number[]} durations durations at the target speed
 * @param {number} [rampMs]
 */
export function applyRamp(durations, rampMs = RAMP_MS) {
  let t = 0;
  return durations.map((d) => {
    const f = RAMP_START + (1 - RAMP_START) * Math.min(1, t / rampMs);
    const scaled = Math.round(d / f);
    t += scaled;
    return scaled;
  });
}

const startsSentence = (toks, i) => i <= 0 || toks[i - 1].endsSentence || toks[i - 1].paragraphEnd;

/** Start of the sentence that holds `index`. */
function sentenceStart(toks, index) {
  let i = Math.max(0, Math.min(index, toks.length - 1));
  while (i > 0 && !startsSentence(toks, i)) i--;
  return i;
}

/** Start of the current sentence, or of the one before when `index` already is a sentence start. */
export function prevSentenceStart(toks, index) {
  const s = sentenceStart(toks, index);
  if (s < index || s === 0) return s;
  return sentenceStart(toks, s - 1);
}

/** Start of the next sentence after `index`. */
export function nextSentenceStart(toks, index) {
  for (let i = Math.max(0, index); i < toks.length; i++) {
    if (toks[i].endsSentence || toks[i].paragraphEnd) return Math.min(i + 1, toks.length - 1);
  }
  return Math.max(0, toks.length - 1);
}

/** Percent read, 0 to 100. */
export const percentOf = (index, total) => (total > 1 ? Math.min(100, Math.round((index / (total - 1)) * 100)) : 0);

/** The speed is capped without the opt-in for fast flashing words. */
export const speedCap = (mode, accepted, max) => (isFlashMode(mode) && !accepted ? Math.min(FAST_RSVP_WPM, max) : max);
