/**
 * Getting own text into the Lesehelfer: paste, .txt, .html (saved web page), .epub and .pdf. Pure functions, no DOM,
 * so everything is unit-tested. Nothing here touches the network.
 */
import { countWords } from '@/core/text.js';

export const MAX_FILE_BYTES = 20 * 1024 * 1024;
export const MAX_CHARS = 2_000_000;
export const MIN_WORDS = 5;
export const ENCODINGS = ['utf-8', 'windows-1252', 'utf-16le', 'utf-16be'];

/** Import problems carry a code, the UI turns it into a message in the user's language. */
export class ImportError extends Error {
  constructor(code, detail = {}) {
    super(code);
    this.code = code;
    this.detail = detail;
  }
}

/**
 * Tidy pasted or loaded text: unify line breaks, drop control characters and soft hyphens,
 * join words split by a hyphen at a line end, turn single line breaks inside a paragraph into spaces
 * and keep blank lines as paragraph breaks.
 * @param {string} raw
 */
export function normalizeText(raw) {
  return raw
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u00AD\u200B]/g, '')
    .replace(/\u00A0/g, ' ')
    .replace(/(\p{L})-\n(\p{Ll})/gu, '$1$2')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/([^\n])\n(?!\n)/g, '$1 ')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

/** A title from the first words of the text. */
export function titleFromText(text, max = 6) {
  const first = text.trim().split(/\s+/).slice(0, max).join(' ');
  return first.length > 48 ? `${first.slice(0, 47)}…` : first;
}

const DE_STOP = new Set(['der', 'die', 'das', 'und', 'ist', 'nicht', 'ein', 'eine', 'zu', 'den', 'mit', 'von', 'auf', 'für', 'auch', 'sich', 'dem', 'es', 'ich', 'sie', 'er', 'wir', 'war', 'als', 'wie', 'aber', 'hat', 'dass']);
const EN_STOP = new Set(['the', 'and', 'is', 'of', 'to', 'in', 'that', 'it', 'was', 'for', 'on', 'are', 'with', 'as', 'his', 'they', 'be', 'at', 'have', 'this', 'from', 'not', 'but', 'had', 'he', 'she', 'you']);

/** Guess 'de' or 'en' from the most common function words. Defaults to 'de'. */
export function guessLang(text) {
  const sample = text.slice(0, 20000).toLocaleLowerCase().match(/\p{L}+/gu) ?? [];
  let de = 0; let en = 0;
  for (const w of sample) { if (DE_STOP.has(w)) de++; if (EN_STOP.has(w)) en++; }
  return en > de * 1.2 ? 'en' : 'de';
}

/**
 * Decode bytes to text. BOMs win. Without one, UTF-8 is tried strictly and windows-1252
 * (typical for old German files) is the fallback. `forced` lets the user pick an encoding.
 * @param {ArrayBuffer|Uint8Array} buffer
 * @param {string} [forced] one of ENCODINGS
 * @returns {{ text:string, encoding:string }}
 */
export function decodeBytes(buffer, forced) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let encoding = forced;
  if (!encoding) {
    if (bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF) encoding = 'utf-8';
    else if (bytes[0] === 0xFF && bytes[1] === 0xFE) encoding = 'utf-16le';
    else if (bytes[0] === 0xFE && bytes[1] === 0xFF) encoding = 'utf-16be';
    else {
      try {
        return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), encoding: 'utf-8' };
      } catch {
        encoding = 'windows-1252';
      }
    }
  }
  return { text: new TextDecoder(encoding).decode(bytes), encoding };
}

/**
 * Check size limits and build the document that is stored. The body is kept as chapters:
 * pasted and .txt texts have one, an epub has one per section.
 * @param {{ title?:string, text?:string, chapters?:{ title:string, text:string }[], author?:string, source:'paste'|'txt'|'epub'|'pdf'|'html', fileName?:string, id?:string, now?:number }} input
 */
export function buildDocument({ title, text, chapters, author, source, fileName, id, now = Date.now() }) {
  const parts = (chapters ?? [{ title: '', text: text ?? '' }])
    .map((c) => ({ title: c.title, text: normalizeText(c.text) }))
    .filter((c) => c.text);
  const chars = parts.reduce((n, c) => n + c.text.length, 0);
  if (chars > MAX_CHARS) throw new ImportError('tooLong', { max: MAX_CHARS });
  const wordCount = parts.reduce((n, c) => n + countWords(c.text), 0);
  if (wordCount < MIN_WORDS) throw new ImportError('tooShort', { min: MIN_WORDS });
  const name = (title ?? '').trim() || (fileName ? fileName.replace(/\.[^.]+$/, '') : '') || titleFromText(parts[0].text);
  const doc = {
    id: id ?? `t-${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    title: name.slice(0, 120),
    lang: guessLang(parts.slice(0, 5).map((c) => c.text).join(' ')),
    source,
    addedAt: now,
    wordCount,
    chars,
    chapters: parts.map((c, i) => ({ title: (c.title || (parts.length > 1 ? `${i + 1}` : name)).slice(0, 120), text: c.text })),
  };
  if (author) doc.author = author.slice(0, 120);
  return doc;
}

/**
 * Read a File (txt) with the size check. Returns the decoded text and the encoding used.
 * @param {{ size:number, name:string, arrayBuffer:()=>Promise<ArrayBuffer> }} file
 * @param {string} [forced]
 */
export async function readTextFile(file, forced) {
  if (file.size > MAX_FILE_BYTES) throw new ImportError('fileTooBig', { max: MAX_FILE_BYTES });
  const buffer = await file.arrayBuffer();
  return { buffer, ...decodeBytes(buffer, forced) };
}

/** Read a File as bytes (epub) with the size check. */
export async function readBinaryFile(file) {
  if (file.size > MAX_FILE_BYTES) throw new ImportError('fileTooBig', { max: MAX_FILE_BYTES });
  return file.arrayBuffer();
}
