import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { createResultStore } from '@/core/storage.js';
import { buildDocument, ImportError } from '@/core/helper/importText.js';
import { MAX_LIBRARY_TEXTS, libraryEntries, sortLibrary } from '@/core/helper/library.js';

/** Above this many characters in all texts together, the library shows a storage warning. */
export const STORAGE_WARN_CHARS = 50_000_000;

/** Library of the user's own texts (Lesehelfer). Everything stays in this browser. */
export const useHelperStore = defineStore('helper', () => {
  const store = createResultStore();
  const texts = ref([]); // metadata only, newest first
  const progress = ref({}); // textId -> { textId, index, total, finished, wpm, mode, updatedAt }
  const sessions = ref([]); // light reading sessions, never exercise results
  const loaded = ref(false);
  const persistent = ref(true);

  async function load() {
    persistent.value = await store.init();
    const [t, p, s] = await Promise.all([store.listTexts(), store.progressMap(), store.listHelperSessions()]);
    // Merge, so a text added while loading is not lost.
    const known = new Set(t.map((x) => x.id));
    texts.value = [...texts.value.filter((x) => !known.has(x.id)), ...t].sort((a, b) => b.addedAt - a.addedAt);
    progress.value = { ...p, ...progress.value };
    sessions.value = [...s, ...sessions.value.filter((x) => !s.some((y) => y.id === x.id))];
    loaded.value = true;
  }

  /** Store a document built by `buildDocument`. Throws on a full disk (QuotaExceededError). */
  async function addDocument(doc) {
    if (!texts.value.some((t) => t.id === doc.id) && texts.value.length >= MAX_LIBRARY_TEXTS) throw new ImportError('libraryFull', { max: MAX_LIBRARY_TEXTS });
    const meta = await store.addText(doc);
    texts.value = [meta, ...texts.value.filter((t) => t.id !== meta.id)];
    return meta;
  }

  const getDocument = (id) => store.getText(id);

  async function rename(id, title) {
    const t = title.trim().slice(0, 120);
    if (!t) return;
    await store.renameText(id, t);
    texts.value = texts.value.map((x) => (x.id === id ? { ...x, title: t } : x));
  }

  async function remove(id) {
    await store.deleteText(id);
    texts.value = texts.value.filter((t) => t.id !== id);
    const rest = { ...progress.value };
    delete rest[id];
    progress.value = rest;
    sessions.value = sessions.value.filter((s) => s.textId !== id);
  }

  async function savePosition(textId, data) {
    const entry = { textId, ...data, updatedAt: Date.now() };
    await store.saveProgress(entry);
    progress.value = { ...progress.value, [textId]: entry };
  }

  async function addSession({ textId, mode, words, ms, wpm }) {
    const s = { id: `hs-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, textId, mode, words, ms, wpm, timestamp: Date.now() };
    await store.addHelperSession(s);
    sessions.value = [...sessions.value, s];
  }

  async function clearAll() {
    await store.clearTexts();
    texts.value = []; progress.value = {}; sessions.value = [];
  }

  /** Full documents for the optional backup (opt-in). */
  async function exportTexts() {
    return (await Promise.all(texts.value.map((t) => store.getText(t.id)))).filter(Boolean);
  }

  async function importTexts(list) {
    // Rebuild every text through buildDocument, so size limits and field types hold for imported files too.
    for (const t of list) {
      let doc;
      try {
        const source = ['paste', 'txt', 'epub', 'pdf', 'html'].includes(t.source) ? t.source : 'paste';
        const now = Number.isFinite(t.addedAt) ? t.addedAt : Date.now();
        doc = buildDocument({ id: t.id.slice(0, 80), title: t.title, author: typeof t.author === 'string' ? t.author : undefined, chapters: t.chapters.map((c) => ({ title: String(c.title ?? ''), text: c.text })), source, now });
      } catch { continue; } // skip a text that breaks the limits
      await addDocument(doc);
    }
  }

  const entries = computed(() => sortLibrary(libraryEntries(texts.value, progress.value)));
  const totalChars = computed(() => texts.value.reduce((n, t) => n + (t.chars ?? 0), 0));
  const storageWarning = computed(() => totalChars.value > STORAGE_WARN_CHARS);
  const wordsReadOf = (id) => sessions.value.filter((s) => s.textId === id).reduce((n, s) => n + s.words, 0);

  return {
    texts, entries, progress, sessions, loaded, persistent, totalChars, storageWarning,
    load, addDocument, getDocument, rename, remove, savePosition, addSession, clearAll, exportTexts, importTexts, wordsReadOf,
  };
});
