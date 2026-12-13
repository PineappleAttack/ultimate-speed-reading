import { describe, it, expect } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';
import { progressPercent, libraryEntries, sortLibrary, filterLibrary, resumeEntry, sourceOf, MAX_LIBRARY_TEXTS } from '@/core/helper/library.js';
import { useHelperStore } from '@/stores/helper.js';
import { buildDocument } from '@/core/helper/importText.js';

const t = (id, addedAt, extra = {}) => ({ id, title: `Text ${id}`, source: 'pdf', addedAt, wordCount: 100, ...extra });

describe('library model', () => {
  it('computes progress from the saved position', () => {
    expect(progressPercent(undefined)).toBe(0);
    expect(progressPercent({ index: 50, total: 101 })).toBe(50);
    expect(progressPercent({ index: 5, total: 101, finished: true })).toBe(100);
    expect(progressPercent({ index: 999, total: 10 })).toBe(100);
  });
  it('falls back to pasted for an unknown source', () => {
    expect(sourceOf('epub')).toBe('epub');
    expect(sourceOf('???')).toBe('paste');
    expect(sourceOf(undefined)).toBe('paste');
  });
  it('joins texts with their position and flags resumable ones', () => {
    const e = libraryEntries([t('a', 1), t('b', 2), t('c', 3)], {
      a: { index: 0, total: 100, updatedAt: 10 },
      b: { index: 40, total: 101, updatedAt: 20 },
      c: { index: 9, total: 100, finished: true, updatedAt: 30 },
    });
    expect(e.map((x) => [x.resumable, x.finished, x.lastReadAt])).toEqual([[false, false, null], [true, false, 20], [false, true, 30]]);
  });
  it('sorts by last read, then by date added', () => {
    const e = libraryEntries([t('a', 1), t('b', 2), t('c', 3)], { a: { index: 5, total: 100, updatedAt: 50 } });
    expect(sortLibrary(e).map((x) => x.id)).toEqual(['a', 'c', 'b']);
  });
  it('filters by title, ignoring case', () => {
    const e = libraryEntries([t('a', 1, { title: 'Faust' }), t('b', 2, { title: 'Momo' })], {});
    expect(filterLibrary(e, ' fau ').map((x) => x.id)).toEqual(['a']);
    expect(filterLibrary(e, '')).toHaveLength(2);
  });
  it('offers the most recent unfinished text for resuming', () => {
    const e = libraryEntries([t('a', 1), t('b', 2)], { a: { index: 5, total: 100, updatedAt: 5 }, b: { index: 50, total: 100, finished: true, updatedAt: 9 } });
    expect(resumeEntry(e).id).toBe('a');
    expect(resumeEntry(libraryEntries([t('a', 1)], {}))).toBeNull();
  });
});

describe('library store', () => {
  it('refuses new texts above the limit but still updates an existing one', async () => {
    setActivePinia(createPinia());
    const h = useHelperStore();
    await h.clearAll();
    h.texts = Array.from({ length: MAX_LIBRARY_TEXTS }, (_, i) => t(`x${i}`, i));
    const doc = buildDocument({ title: 'Neu', text: 'eins zwei drei vier fünf sechs', source: 'paste' });
    await expect(h.addDocument(doc)).rejects.toMatchObject({ code: 'libraryFull' });
    await h.addDocument({ ...doc, id: 'x3' });
    expect(h.texts).toHaveLength(MAX_LIBRARY_TEXTS);
    await h.clearAll();
  });
  it('exposes entries sorted with progress', async () => {
    setActivePinia(createPinia());
    const h = useHelperStore();
    await h.clearAll();
    const a = await h.addDocument(buildDocument({ title: 'A', text: 'eins zwei drei vier fünf sechs', source: 'epub', id: 'a1', now: 1 }));
    await h.addDocument(buildDocument({ title: 'B', text: 'eins zwei drei vier fünf sechs', source: 'txt', id: 'b1', now: 2 }));
    await h.savePosition(a.id, { index: 3, total: 6, finished: false });
    expect(h.entries.map((e) => e.id)).toEqual(['a1', 'b1']);
    expect(h.entries[0]).toMatchObject({ resumable: true, source: 'epub' });
    await h.clearAll();
  });
});
