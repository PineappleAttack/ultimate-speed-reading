/**
 * Text processing: the single source of truth for the app and the content validator.
 */

const WORD_RE = /[\p{L}\p{N}]+(?:[-'’][\p{L}\p{N}]+)*/gu;

/**
 * Split text into word tokens. Hyphenated compounds count as one word,
 * German compounds are single words by nature.
 * @param {string} text
 * @returns {string[]}
 */
export function words(text) {
  return text.match(WORD_RE) ?? [];
}

/**
 * Tokens with punctuation attached to the word that carries it.
 * @param {string} text
 * @returns {{ word: string, text: string, endsSentence: boolean, endsClause: boolean, paragraphEnd: boolean }[]}
 */
export function tokens(text) {
  const out = [];
  const paragraphs = text.split(/\n\s*\n/);
  paragraphs.forEach((p) => {
    const raw = p.split(/\s+/).filter(Boolean);
    raw.forEach((t, i) => {
      const w = words(t);
      if (!w.length) return;
      out.push({
        word: w.join(' '),
        text: t,
        endsSentence: /[.!?…]["»“”')\]]*$/.test(t),
        endsClause: /[,;:–—]["»“”')\]]*$/.test(t),
        paragraphEnd: i === raw.length - 1,
      });
    });
  });
  return out;
}

/** @param {string} text @returns {number} */
export function countWords(text) {
  return words(text).length;
}

/**
 * Split into sentences. Abbreviations like "z. B." and "d. h." do not end a sentence.
 * @param {string} text
 * @returns {string[]}
 */
export function sentences(text) {
  const protectedText = text
    .replace(/\b(z|d|u|v|bzw|ca|usw|etc|Nr|Dr|Prof|vgl|ggf|evtl|bspw|inkl|sog)\.\s?(?=[\p{L}\d])/gu, (m) => m.replace('.', '\uE000'))
    .replace(/(\d)\.\s(?=\p{Ll})/gu, '$1\uE000 ');
  return protectedText
    .split(/(?<=[.!?…]["»“”')\]]*)\s+(?=[\p{Lu}\d„"»(])/u)
    .map((s) => s.replace(/\uE000/g, '.').trim())
    .filter((s) => words(s).length > 0);
}

/**
 * LIX = words / sentences + (long words > 6 letters * 100) / words.
 * @param {string} text
 * @returns {number}
 */
export function lix(text) {
  const w = words(text);
  const s = sentences(text);
  if (!w.length || !s.length) return 0;
  const long = w.filter((x) => x.replace(/[^\p{L}\p{N}]/gu, '').length > 6).length;
  return w.length / s.length + (long * 100) / w.length;
}

/**
 * Levenshtein edit distance.
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
export function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

/**
 * Does a typed word match the target? Words of 5+ letters allow one typo.
 * @param {string} typed
 * @param {string} target
 */
export function fuzzyMatch(typed, target) {
  const a = typed.trim().toLocaleLowerCase('de');
  const b = target.trim().toLocaleLowerCase('de');
  if (!a) return false;
  if (a === b) return true;
  return b.length >= 5 && levenshtein(a, b) <= 1;
}

/**
 * Group tokens into chunks of up to `size` words, following phrase boundaries:
 * a chunk never runs across a sentence end and prefers to end at a comma.
 * @param {ReturnType<typeof tokens>} toks
 * @param {number} size
 * @returns {{ text: string, words: number, endsSentence: boolean, endsClause: boolean, paragraphEnd: boolean }[]}
 */
export function chunk(toks, size) {
  const out = [];
  let cur = [];
  const flush = () => {
    if (!cur.length) return;
    const last = cur[cur.length - 1];
    out.push({
      text: cur.map((t) => t.text).join(' '),
      words: cur.length,
      endsSentence: last.endsSentence,
      endsClause: last.endsClause,
      paragraphEnd: last.paragraphEnd,
    });
    cur = [];
  };
  for (const t of toks) {
    cur.push(t);
    const full = cur.length >= size;
    const softEnd = t.endsClause && cur.length >= Math.ceil(size / 2);
    if (t.endsSentence || t.paragraphEnd || full || softEnd) flush();
  }
  flush();
  return out;
}

/**
 * Optimal recognition point: index of the letter to highlight in a word.
 * @param {string} word
 * @returns {number}
 */
export function orpIndex(word) {
  const n = word.length;
  if (n <= 1) return 0;
  if (n <= 5) return 1;
  if (n <= 9) return 2;
  if (n <= 13) return 3;
  return 4;
}
