/**
 * Pure helpers for the Lesehelfer library: progress, sorting and filtering of the saved texts.
 * The views stay thin and these functions are unit-tested.
 */

/** Most texts the library holds. Matches the limit for backup import. */
export const MAX_LIBRARY_TEXTS = 500;

/** Number of texts from which the library list offers a filter field. */
export const FILTER_FROM = 6;

/** Source types shown as a label. Anything unknown counts as pasted text. */
export const SOURCE_TYPES = ['paste', 'txt', 'epub', 'pdf', 'html'];

/** @param {string|undefined} source */
export const sourceOf = (source) => (SOURCE_TYPES.includes(source) ? source : 'paste');

/**
 * Reading progress in percent (0 to 100) from a saved position.
 * @param {{ index?:number, total?:number, finished?:boolean }|undefined|null} p
 */
export function progressPercent(p) {
  if (!p) return 0;
  if (p.finished) return 100;
  const done = Math.round(((p.index ?? 0) / Math.max(1, (p.total ?? 1) - 1)) * 100);
  return Math.max(0, Math.min(100, done));
}

/**
 * Join text metadata with the saved position. A text can be read again from the start once it is finished.
 * @param {{ id:string, title:string, source?:string, addedAt:number, wordCount:number }[]} texts
 * @param {Record<string, { index?:number, total?:number, finished?:boolean, updatedAt?:number }>} progress
 */
export function libraryEntries(texts, progress) {
  return texts.map((t) => {
    const p = progress[t.id];
    const percent = progressPercent(p);
    return {
      ...t,
      source: sourceOf(t.source),
      percent,
      finished: Boolean(p?.finished),
      lastReadAt: p?.updatedAt && percent > 0 ? p.updatedAt : null,
      resumable: percent > 0 && percent < 100,
    };
  });
}

/** Most recently read first, then texts never started by date added (newest first). */
export function sortLibrary(entries) {
  return [...entries].sort((a, b) => (b.lastReadAt ?? 0) - (a.lastReadAt ?? 0) || b.addedAt - a.addedAt);
}

/** Case-insensitive title filter. An empty query keeps everything. */
export function filterLibrary(entries, query) {
  const q = (query ?? '').trim().toLocaleLowerCase();
  return q ? entries.filter((e) => e.title.toLocaleLowerCase().includes(q)) : entries;
}

/** The text to offer as "continue": the most recently read one that is neither new nor finished. */
export function resumeEntry(entries) {
  return sortLibrary(entries).find((e) => e.resumable && e.lastReadAt) ?? null;
}
