import { openSpeedrDb } from './db.js';

export const SETTINGS_KEY = 'speedr.settings.v1';
export const SESSION_KEY = 'speedr.session.v1';
export const SCHEMA_VERSION = 1;
export const MAX_IMPORT_RESULTS = 200_000;
export const MAX_IMPORT_TEXTS = 500;

/** In-memory stand-in for localStorage when it is blocked. */
const memoryLs = new Map();
const ls = {
  get(key) {
    try { return window.localStorage.getItem(key); } catch { return memoryLs.get(key) ?? null; }
  },
  set(key, value) {
    try { window.localStorage.setItem(key, value); } catch { memoryLs.set(key, value); }
  },
  remove(key) {
    try { window.localStorage.removeItem(key); } catch { memoryLs.delete(key); }
  },
};

/** Deep copy that strips Vue proxies and other non-cloneable values. */
const plain = (value) => JSON.parse(JSON.stringify(value));

/** Read JSON from localStorage and merge it over defaults (new keys stay compatible). */
export function loadJson(key, defaults) {
  try {
    const raw = ls.get(key);
    if (!raw) return structuredClone(defaults);
    const parsed = JSON.parse(raw);
    return { ...structuredClone(defaults), ...parsed };
  } catch {
    return structuredClone(defaults);
  }
}
export const saveJson = (key, value) => ls.set(key, JSON.stringify(value));
export const removeKey = (key) => ls.remove(key);

/**
 * Result storage. Uses IndexedDB, falls back to memory (and says so via `persistent`).
 * @param {{ dbName?: string, forceMemory?: boolean }} [opts]
 */
export function createResultStore(opts = {}) {
  let dbPromise = null;
  let persistent = !opts.forceMemory;
  const mem = { results: new Map(), seen: new Map(), texts: new Map(), bodies: new Map(), progress: new Map(), sessions: new Map() };

  async function db() {
    if (!persistent) return null;
    if (!dbPromise) {
      // Opening can throw at once (sandboxed frames, some private modes), so start it inside a promise.
      dbPromise = new Promise((resolve) => {
        if (typeof indexedDB === 'undefined') throw new Error('no idb');
        resolve(openSpeedrDb(opts.dbName));
      }).catch(() => { persistent = false; return null; });
    }
    return dbPromise;
  }

  return {
    get persistent() { return persistent; },
    /** Resolves to true when IndexedDB works. */
    async init() { await db(); return persistent; },
    async addResult(input) {
      const result = plain(input);
      const d = await db();
      if (d) await d.put('results', result); else mem.results.set(result.id, result);
      return result;
    },
    async listResults(exerciseId) {
      const d = await db();
      let all;
      if (d) all = exerciseId ? await d.getAllFromIndex('results', 'exerciseId', exerciseId) : await d.getAll('results');
      else all = [...mem.results.values()].filter((r) => !exerciseId || r.exerciseId === exerciseId);
      return all.sort((a, b) => a.timestamp - b.timestamp);
    },
    async markSeen(contentId, timestamp = Date.now()) {
      const entry = { contentId, timestamp };
      const d = await db();
      if (d) await d.put('seenContent', entry); else mem.seen.set(contentId, entry);
    },
    /** @returns {Promise<Record<string, number>>} contentId -> last seen timestamp */
    async seenMap() {
      const d = await db();
      const all = d ? await d.getAll('seenContent') : [...mem.seen.values()];
      return Object.fromEntries(all.map((e) => [e.contentId, e.timestamp]));
    },
    /** Remove results and seen markers only; own texts stay. Used by "replace" imports. */
    async clearResults() {
      const d = await db();
      if (d) { await d.clear('results'); await d.clear('seenContent'); }
      mem.results.clear(); mem.seen.clear();
    },
    async clearAll() {
      const d = await db();
      if (d) { await d.clear('results'); await d.clear('seenContent'); }
      mem.results.clear(); mem.seen.clear();
      await this.clearTexts();
    },

    // ---- Lesehelfer: own texts (stay in this browser) ----
    /** @param {{ id:string, title:string, chapters:{title:string,text:string}[] } & Record<string, any>} doc */
    async addText(doc) {
      const { chapters, ...meta } = plain(doc);
      const d = await db();
      if (d) {
        const tx = d.transaction(['texts', 'textBodies'], 'readwrite');
        await Promise.all([tx.objectStore('texts').put(meta), tx.objectStore('textBodies').put({ id: meta.id, chapters }), tx.done]);
      } else { mem.texts.set(meta.id, meta); mem.bodies.set(meta.id, { id: meta.id, chapters }); }
      return meta;
    },
    /** Metadata only, newest first. */
    async listTexts() {
      const d = await db();
      const all = d ? await d.getAll('texts') : [...mem.texts.values()];
      return all.sort((a, b) => b.addedAt - a.addedAt);
    },
    /** Metadata plus chapters, or null. */
    async getText(id) {
      const d = await db();
      const meta = d ? await d.get('texts', id) : mem.texts.get(id);
      if (!meta) return null;
      const body = d ? await d.get('textBodies', id) : mem.bodies.get(id);
      return { ...meta, chapters: body?.chapters ?? [] };
    },
    async renameText(id, title) {
      const d = await db();
      const meta = d ? await d.get('texts', id) : mem.texts.get(id);
      if (!meta) return;
      const next = { ...meta, title };
      if (d) await d.put('texts', next); else mem.texts.set(id, next);
    },
    async deleteText(id) {
      const d = await db();
      if (d) {
        const tx = d.transaction(['texts', 'textBodies', 'readingProgress'], 'readwrite');
        await Promise.all([tx.objectStore('texts').delete(id), tx.objectStore('textBodies').delete(id), tx.objectStore('readingProgress').delete(id), tx.done]);
        const sessions = await d.getAllKeysFromIndex('helperSessions', 'textId', id);
        for (const k of sessions) await d.delete('helperSessions', k);
      }
      mem.texts.delete(id); mem.bodies.delete(id); mem.progress.delete(id);
      for (const [k, v] of mem.sessions) if (v.textId === id) mem.sessions.delete(k);
    },
    async clearTexts() {
      const d = await db();
      if (d) for (const n of ['texts', 'textBodies', 'readingProgress', 'helperSessions']) await d.clear(n);
      mem.texts.clear(); mem.bodies.clear(); mem.progress.clear(); mem.sessions.clear();
    },
    /** @param {{ textId:string, index:number }} p */
    async saveProgress(p) {
      const entry = plain({ ...p, updatedAt: p.updatedAt ?? Date.now() });
      const d = await db();
      if (d) await d.put('readingProgress', entry); else mem.progress.set(entry.textId, entry);
    },
    async getProgress(textId) {
      const d = await db();
      return (d ? await d.get('readingProgress', textId) : mem.progress.get(textId)) ?? null;
    },
    /** @returns {Promise<Record<string, any>>} textId -> progress */
    async progressMap() {
      const d = await db();
      const all = d ? await d.getAll('readingProgress') : [...mem.progress.values()];
      return Object.fromEntries(all.map((p) => [p.textId, p]));
    },
    /** Light reading sessions (words, ms). They never count as exercise results. */
    async addHelperSession(session) {
      const entry = plain(session);
      const d = await db();
      if (d) await d.put('helperSessions', entry); else mem.sessions.set(entry.id, entry);
    },
    async listHelperSessions() {
      const d = await db();
      const all = d ? await d.getAll('helperSessions') : [...mem.sessions.values()];
      return all.sort((a, b) => a.timestamp - b.timestamp);
    },
  };
}

/** Ask the browser not to evict our data. Safari may delete IndexedDB otherwise. */
export async function requestPersistence() {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

/**
 * Build an export object.
 * @param {{ settings:object, results:object[], seen:Record<string,number>, appVersion:string }} data
 */
export function buildExport({ settings, results, seen, appVersion, texts }) {
  const out = { schemaVersion: SCHEMA_VERSION, exportedAt: Date.now(), appVersion, settings, results, seen };
  if (texts?.length) out.texts = texts; // opt-in: own texts can be large and private
  return out;
}

const invalid = (error) => ({ ok: false, error });

const isPlainObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const isValidResult = (r) => Boolean(r) && typeof r.id === 'string' && typeof r.exerciseId === 'string' && Number.isFinite(r.timestamp)
  && (r.progressScore == null || Number.isFinite(r.progressScore))
  && (r.level == null || Number.isFinite(r.level))
  && (r.durationMs == null || Number.isFinite(r.durationMs))
  && (r.raw == null || isPlainObject(r.raw));

/**
 * Give an imported result the fields the app reads without a guard (`raw`, `durationMs`),
 * so a hand-edited or damaged backup cannot make statistics throw or show NaN.
 * @param {any} r a result that passed validateImport
 */
export function sanitizeResult(r) {
  return { ...r, raw: isPlainObject(r.raw) ? r.raw : {}, durationMs: Number.isFinite(r.durationMs) ? Math.max(0, r.durationMs) : 0 };
}

const isValidText = (t) => Boolean(t) && typeof t.id === 'string' && typeof t.title === 'string' && Array.isArray(t.chapters)
  && t.chapters.every((c) => c && typeof c.text === 'string');

/** @returns {string|null} an error message, or null when the optional `seen` map is fine. */
function seenError(seen) {
  if (seen === undefined) return null;
  const wellFormed = isPlainObject(seen) && Object.values(seen).every(Number.isFinite);
  return wellFormed ? null : 'Die Liste gesehener Inhalte ist beschädigt.';
}

/** @returns {string|null} an error message, or null when the optional `texts` list is fine. */
function textsError(texts) {
  if (texts === undefined) return null;
  if (Array.isArray(texts) && texts.length > MAX_IMPORT_TEXTS) return 'Die Datei enthält zu viele Texte.';
  if (!Array.isArray(texts) || !texts.every(isValidText)) return 'Mindestens ein Text in der Datei ist beschädigt.';
  return null;
}

function buildPreview(data) {
  const timestamps = data.results.map((r) => r.timestamp);
  return {
    results: data.results.length,
    from: timestamps.length ? Math.min(...timestamps) : null,
    to: timestamps.length ? Math.max(...timestamps) : null,
    exerciseIds: [...new Set(data.results.map((r) => r.exerciseId))],
    texts: data.texts?.length ?? 0,
  };
}

/**
 * Validate an import file. Returns a preview, never writes anything.
 * @param {any} data
 * @returns {{ ok:boolean, error?:string, preview?:{ results:number, from:number|null, to:number|null, exerciseIds:string[], texts:number } }}
 */
export function validateImport(data) {
  if (!data || typeof data !== 'object') return invalid('Die Datei enthält kein gültiges JSON-Objekt.');
  if (data.schemaVersion !== SCHEMA_VERSION) return invalid(`Nicht unterstützte Version: ${data.schemaVersion}.`);
  if (!Array.isArray(data.results)) return invalid('Die Ergebnisliste fehlt.');
  if (data.results.length > MAX_IMPORT_RESULTS) return invalid('Die Datei enthält zu viele Ergebnisse.');
  const error = seenError(data.seen)
    ?? (data.results.every(isValidResult) ? null : 'Mindestens ein Ergebnis ist beschädigt.')
    ?? textsError(data.texts);
  return error ? invalid(error) : { ok: true, preview: buildPreview(data) };
}

/**
 * Compare a validated import with what is already stored, so the preview can say what will change.
 * Results are matched by id: a merge keeps existing ones and adds the rest; a replace swaps the history.
 * @param {{ results:{id:string}[] }} data
 * @param {{ id:string }[]} existing results already stored
 * @returns {{ added:number, duplicates:number, current:number }}
 */
export function diffImport(data, existing) {
  const have = new Set(existing.map((r) => r.id));
  const duplicates = data.results.filter((r) => have.has(r.id)).length;
  return { added: data.results.length - duplicates, duplicates, current: existing.length };
}
