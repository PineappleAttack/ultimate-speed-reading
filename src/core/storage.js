import { openSpeedrDb } from './db.js';
import { exercises } from '@/exercises/registry.js';
import { MAX_CHARS } from './helper/importText.js';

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

const FORBIDDEN = ['__proto__', 'constructor', 'prototype'];
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/**
 * Read JSON from localStorage. Object defaults are merged with the stored object (new keys stay compatible);
 * stored values of another shape (array, string, number) fall back to the defaults. Defaults that are not
 * an object (for example `null` for a list) accept an array or object as stored, or fall back.
 * Keys that could pollute a prototype are dropped. Stored data is never trusted beyond its shape.
 */
export function loadJson(key, defaults) {
  try {
    const raw = ls.get(key);
    if (!raw) return structuredClone(defaults);
    const parsed = JSON.parse(raw);
    if (!isObj(defaults)) return Array.isArray(parsed) || isObj(parsed) ? parsed : structuredClone(defaults);
    if (!isObj(parsed)) return structuredClone(defaults);
    for (const k of FORBIDDEN) delete parsed[k];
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
 * Settings are deliberately not exported: they are device-specific (notifications, sound, vibration) and import never restored them.
 * Older backups that still contain a `settings` key stay importable; the key is ignored.
 * @param {{ results:object[], seen:Record<string,number>, appVersion:string, texts?:object[] }} data
 */
export function buildExport({ results, seen, appVersion, texts }) {
  const out = { schemaVersion: SCHEMA_VERSION, exportedAt: Date.now(), appVersion, results, seen };
  if (texts?.length) out.texts = texts; // opt-in: own texts can be large and private
  return out;
}

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const isPlainObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const isNum = (v, min, max) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const isStr = (v, max) => typeof v === 'string' && v.length <= max;

/** Hard caps for imported files. A real backup stays far below all of them. */
export const IMPORT_LIMITS = Object.freeze({
  idChars: 200,
  stringChars: 5000,
  timestampMax: 4_102_444_800_000, // 2100-01-01
  durationMaxMs: 24 * 60 * 60 * 1000,
  scoreAbs: 1000,
  levelMax: 1000,
  jsonDepth: 6,
  jsonNodes: 5000,
  seenEntries: MAX_IMPORT_RESULTS,
  textChapters: 5000,
  titleChars: 500,
});

const knownExerciseIds = new Set(exercises.map((e) => e.id));

/** True for plain JSON that stays within depth, node count and string length, with no prototype-polluting keys. */
export function isBoundedJson(value, { depth = IMPORT_LIMITS.jsonDepth, nodes = IMPORT_LIMITS.jsonNodes, str = IMPORT_LIMITS.stringChars } = {}) {
  let left = nodes;
  const walk = (v, d) => {
    if (--left < 0 || d < 0) return false;
    if (v === null || typeof v === 'boolean') return true;
    if (typeof v === 'number') return Number.isFinite(v);
    if (typeof v === 'string') return v.length <= str;
    if (Array.isArray(v)) return v.every((x) => walk(x, d - 1));
    if (isPlainObject(v)) return Object.keys(v).every((k) => !FORBIDDEN_KEYS.has(k) && k.length <= str && walk(v[k], d - 1));
    return false;
  };
  return walk(value, depth);
}

const optional = (v, check) => v == null || check(v);

const isValidResult = (r) => isPlainObject(r)
  && isStr(r.id, IMPORT_LIMITS.idChars) && r.id !== ''
  && typeof r.exerciseId === 'string' && knownExerciseIds.has(r.exerciseId)
  && isNum(r.timestamp, 0, IMPORT_LIMITS.timestampMax)
  && optional(r.progressScore, (v) => isNum(v, -IMPORT_LIMITS.scoreAbs, IMPORT_LIMITS.scoreAbs))
  && optional(r.level, (v) => isNum(v, 0, IMPORT_LIMITS.levelMax))
  && optional(r.durationMs, (v) => isNum(v, 0, IMPORT_LIMITS.durationMaxMs))
  && optional(r.raw, (v) => isPlainObject(v) && isBoundedJson(v))
  && optional(r.params, (v) => isPlainObject(v) && isBoundedJson(v))
  && optional(r.passed, (v) => typeof v === 'boolean')
  && optional(r.repeated, (v) => typeof v === 'boolean')
  && optional(r.contentId, (v) => isStr(v, IMPORT_LIMITS.idChars))
  && optional(r.appVersion, (v) => isStr(v, 40));

/**
 * Keep only the fields the app writes, and give the ones it reads without a guard (`raw`, `durationMs`) a value,
 * so unknown keys from a hand-edited or hostile backup never reach the database and statistics cannot throw or show NaN.
 * @param {any} r a result that passed validateImport
 */
export function sanitizeResult(r) {
  const out = { id: r.id, exerciseId: r.exerciseId, timestamp: r.timestamp };
  for (const key of ['level', 'progressScore', 'passed', 'repeated', 'contentId', 'appVersion', 'params']) {
    if (r[key] !== undefined) out[key] = r[key];
  }
  out.raw = isPlainObject(r.raw) ? r.raw : {};
  out.durationMs = Number.isFinite(r.durationMs) ? Math.max(0, r.durationMs) : 0;
  return out;
}

const isValidChapter = (c) => isPlainObject(c) && typeof c.text === 'string' && optional(c.title, (v) => isStr(v, IMPORT_LIMITS.titleChars));

const isValidText = (t) => isPlainObject(t) && isStr(t.id, IMPORT_LIMITS.idChars) && t.id !== '' && isStr(t.title, IMPORT_LIMITS.titleChars)
  && optional(t.author, (v) => isStr(v, IMPORT_LIMITS.titleChars))
  && Array.isArray(t.chapters) && t.chapters.length <= IMPORT_LIMITS.textChapters && t.chapters.every(isValidChapter)
  && t.chapters.reduce((n, c) => n + c.text.length, 0) <= MAX_CHARS;

/** @returns {{key:string, params?:object}|null} an error, or null when the optional `seen` map is fine. */
function seenError(seen) {
  if (seen === undefined) return null;
  if (!isPlainObject(seen)) return { key: 'settings.importError.seen' };
  const keys = Object.keys(seen);
  if (keys.length > IMPORT_LIMITS.seenEntries) return { key: 'settings.importError.tooManySeen' };
  const ok = keys.every((k) => k.length <= IMPORT_LIMITS.idChars && !FORBIDDEN_KEYS.has(k) && isNum(seen[k], 0, IMPORT_LIMITS.timestampMax));
  return ok ? null : { key: 'settings.importError.seen' };
}

/** @returns {{key:string, params?:object}|null} an error, or null when the optional `texts` list is fine. */
function textsError(texts) {
  if (texts === undefined) return null;
  if (Array.isArray(texts) && texts.length > MAX_IMPORT_TEXTS) return { key: 'settings.importError.tooManyTexts' };
  if (!Array.isArray(texts) || !texts.every(isValidText)) return { key: 'settings.importError.text' };
  return null;
}

function buildPreview(data) {
  let from = Infinity;
  let to = -Infinity;
  const ids = new Set();
  for (const r of data.results) {
    if (r.timestamp < from) from = r.timestamp;
    if (r.timestamp > to) to = r.timestamp;
    ids.add(r.exerciseId);
  }
  return {
    results: data.results.length,
    from: data.results.length ? from : null,
    to: data.results.length ? to : null,
    exerciseIds: [...ids],
    texts: data.texts?.length ?? 0,
  };
}

/**
 * Validate an import file. Returns a preview, never writes anything.
 * On failure `errorKey` is an i18n key (with `errorParams`) for the caller to translate.
 * Unknown top-level keys and unknown result fields are ignored and never stored.
 * @param {any} data
 * @returns {{ ok:boolean, errorKey?:string, errorParams?:object, preview?:{ results:number, from:number|null, to:number|null, exerciseIds:string[], texts:number } }}
 */
export function validateImport(data) {
  const fail = (key, params) => ({ ok: false, errorKey: key, errorParams: params });
  if (!isPlainObject(data)) return fail('settings.importError.notObject');
  if (data.schemaVersion !== SCHEMA_VERSION) return fail('settings.importError.version', { v: isStr(data.schemaVersion, 20) || typeof data.schemaVersion === 'number' ? String(data.schemaVersion) : '?' });
  if (!Array.isArray(data.results)) return fail('settings.importError.noResults');
  if (data.results.length > MAX_IMPORT_RESULTS) return fail('settings.importError.tooManyResults');
  const error = seenError(data.seen)
    ?? (data.results.every(isValidResult) ? null : { key: 'settings.importError.result' })
    ?? textsError(data.texts);
  return error ? fail(error.key, error.params) : { ok: true, preview: buildPreview(data) };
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
