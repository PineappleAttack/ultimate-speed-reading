import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { reactive } from 'vue';
import { createRandom } from '@/core/useRandom.js';
import { words, tokens, sentences, lix, levenshtein, fuzzyMatch, chunk, orpIndex } from '@/core/text.js';
import { rawWpm, standardWpm, transferWpm, effectiveWpm, msPerWord } from '@/core/wpm.js';
import { progressScore, ANCHORS } from '@/core/scoring.js';
import { stepStaircase, readingVerdict, readingWpmForLevel } from '@/core/staircase.js';
import { createScheduler, playTimeline } from '@/core/useScheduler.js';
import { snapRate, toFrames } from '@/core/useRefreshRate.js';
import { pickContent } from '@/core/contentPicker.js';
import { useExerciseRunner } from '@/core/useExerciseRunner.js';
import { createResultStore, validateImport, sanitizeResult, buildExport, loadJson, saveJson } from '@/core/storage.js';

describe('useRandom', () => {
  it('is deterministic per seed', () => {
    const a = createRandom(42); const b = createRandom(42);
    expect([a.next(), a.next(), a.int(1, 9)]).toEqual([b.next(), b.next(), b.int(1, 9)]);
  });
  it('shuffles without losing items and stays within bounds', () => {
    const r = createRandom(1);
    expect(r.shuffle([1, 2, 3, 4, 5]).sort()).toEqual([1, 2, 3, 4, 5]);
    for (let i = 0; i < 200; i++) { const v = r.int(3, 5); expect(v).toBeGreaterThanOrEqual(3); expect(v).toBeLessThanOrEqual(5); }
    expect(['a', 'b']).toContain(r.pick(['a', 'b']));
    expect(typeof r.chance(0.5)).toBe('boolean');
  });
});

describe('text', () => {
  it('counts words incl. hyphenated compounds', () => {
    expect(words('Das ist ein E-Mail-Programm, oder?')).toEqual(['Das', 'ist', 'ein', 'E-Mail-Programm', 'oder']);
  });
  it('splits sentences and ignores abbreviations', () => {
    expect(sentences('Das ist z. B. ein Test. Und noch einer! Wirklich?')).toHaveLength(3);
  });
  it('computes LIX', () => {
    // 6 words, 1 sentence, 1 long word (>6 letters): 6 + 100/6
    expect(lix('Der Hund jagt die Katze gestern.')).toBeCloseTo(6 + (1 * 100) / 6, 5);
    expect(lix('')).toBe(0);
  });
  it('levenshtein and fuzzy matching', () => {
    expect(levenshtein('kitten', 'sitting')).toBe(3);
    expect(levenshtein('', 'abc')).toBe(3);
    expect(fuzzyMatch('Tisch', 'tisch')).toBe(true);
    expect(fuzzyMatch('Fenstr', 'Fenster')).toBe(true);
    expect(fuzzyMatch('Hu', 'Hund')).toBe(false);
    expect(fuzzyMatch('Haus', 'Maus')).toBe(false);
    expect(fuzzyMatch('', 'Maus')).toBe(false);
  });
  it('chunks follow sentence ends', () => {
    const t = tokens('Ein kurzer Satz. Noch ein Satz, der länger ist.');
    const c = chunk(t, 4);
    expect(c[0].text).toBe('Ein kurzer Satz.');
    expect(c[0].endsSentence).toBe(true);
    expect(c.reduce((s, x) => s + x.words, 0)).toBe(t.length);
  });
  it('tokens mark paragraph ends', () => {
    const t = tokens('Eins zwei.\n\nDrei vier.');
    expect(t.filter((x) => x.paragraphEnd)).toHaveLength(2);
  });
  it('orp index grows with length', () => {
    expect([orpIndex('a'), orpIndex('Haus'), orpIndex('Fenster'), orpIndex('Sonnenschein'), orpIndex('Straßenbahnhaltestelle')]).toEqual([0, 1, 2, 3, 4]);
  });
});

describe('wpm', () => {
  it('computes the definitions', () => {
    expect(rawWpm(300, 60000)).toBe(300);
    expect(standardWpm(1800, 60000)).toBe(300);
    expect(transferWpm(1800, 60000, 40)).toBe(300);
    expect(transferWpm(1800, 60000, 50)).toBe(375);
    expect(transferWpm(1800, 60000, 0)).toBe(0);
    expect(effectiveWpm(300, 0.75)).toBe(225);
    expect(msPerWord(300)).toBe(200);
    expect(rawWpm(1, 0)).toBe(0);
    expect(standardWpm(1, 0)).toBe(0);
  });
});

describe('scoring', () => {
  it('maps anchors and clamps', () => {
    expect(progressScore(375, ANCHORS.r1)).toBe(50);
    expect(progressScore(100, ANCHORS.r1)).toBe(0);
    expect(progressScore(900, ANCHORS.r1)).toBe(100);
  });
  it('supports inverted anchors (lower is better)', () => {
    expect(progressScore(55, ANCHORS.e1)).toBe(50);
    expect(progressScore(10, ANCHORS.e1)).toBe(100);
  });
  it('handles degenerate anchors', () => {
    expect(progressScore(5, { zero: 1, hundred: 1 })).toBe(0);
  });
});

describe('staircase', () => {
  const b = { min: 1, max: 3 };
  it('raises after two passes and lowers after two fails', () => {
    let s = { level: 1, streak: 0 };
    s = stepStaircase(s, true, b); expect(s.level).toBe(1);
    s = stepStaircase(s, true, b); expect(s).toMatchObject({ level: 2, change: 1, streak: 0 });
    s = stepStaircase(s, false, b); s = stepStaircase(s, false, b);
    expect(s).toMatchObject({ level: 1, change: -1 });
  });
  it('respects bounds and resets mixed streaks', () => {
    let s = { level: 3, streak: 0 };
    s = stepStaircase(s, true, b); s = stepStaircase(s, true, b);
    expect(s.level).toBe(3);
    s = stepStaircase({ level: 1, streak: 0 }, false, b); s = stepStaircase(s, false, b);
    expect(s.level).toBe(1);
    s = stepStaircase({ level: 2, streak: 1 }, false, b);
    expect(s.streak).toBe(-1);
  });
  it('reading verdict averages the last 3 runs', () => {
    expect(readingVerdict([], 0.8)).toMatchObject({ passed: true, failed: false });
    expect(readingVerdict([0.4, 0.6], 0.8).avg).toBeCloseTo(0.6);
    expect(readingVerdict([0.4, 0.4], 0.4)).toMatchObject({ passed: false, failed: true });
    expect(readingVerdict([1, 0.2, 0.2], 0.2).avg).toBeCloseTo(0.2);
    expect(readingWpmForLevel(4)).toBe(250);
  });
});

describe('scheduler', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const mk = () => createScheduler({ now: () => performance.now() });

  it('fires at absolute times with no drift over 60 s', () => {
    const s = mk();
    const start = performance.now();
    const hits = [];
    for (let n = 1; n <= 240; n++) s.at(start + n * 250, () => hits.push(performance.now() - start));
    vi.advanceTimersByTime(60000);
    expect(hits).toHaveLength(240);
    expect(Math.abs(hits[239] - 60000)).toBeLessThan(5);
    expect(s.stats().maxJitterMs).toBeLessThan(5);
    expect(s.stats().events).toBe(240);
  });
  it('pauses and resumes by shifting the timeline', () => {
    const s = mk(); const start = performance.now(); let at = 0;
    s.at(start + 1000, () => { at = performance.now() - start; });
    vi.advanceTimersByTime(400);
    s.pause(); expect(s.paused).toBe(true);
    vi.advanceTimersByTime(5000);
    expect(at).toBe(0);
    s.resume();
    vi.advanceTimersByTime(700);
    expect(at).toBeCloseTo(6000, -1);
  });
  it('can cancel and clear', () => {
    const s = mk(); const fn = vi.fn();
    const cancel = s.after(100, fn); cancel();
    s.after(100, fn); s.clear();
    vi.advanceTimersByTime(500);
    expect(fn).not.toHaveBeenCalled();
    expect(s.pendingCount).toBe(0);
  });
  it('plays a timeline', () => {
    const s = mk(); const steps = []; let done = false;
    playTimeline(s, [100, 200, 50], (i) => steps.push(i), () => { done = true; });
    vi.advanceTimersByTime(349); expect(done).toBe(false);
    vi.advanceTimersByTime(2);
    expect(steps).toEqual([0, 1, 2]); expect(done).toBe(true);
  });
  it('arming while paused defers until resume', () => {
    const s = mk(); const fn = vi.fn();
    s.pause(); s.after(10, fn);
    vi.advanceTimersByTime(100); expect(fn).not.toHaveBeenCalled();
    s.resume(); vi.advanceTimersByTime(20); expect(fn).toHaveBeenCalled();
  });
});

describe('refresh rate', () => {
  it('snaps and rounds to frames', () => {
    expect(snapRate(59.7)).toBe(60); expect(snapRate(119)).toBe(120); expect(snapRate(NaN)).toBe(60);
    expect(toFrames(100, 60)).toEqual({ frames: 6, ms: 100 });
    expect(toFrames(100, 120).frames).toBe(12);
    expect(toFrames(1, 60).frames).toBe(1);
  });
});

describe('contentPicker', () => {
  const pool = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  it('prefers unseen', () => {
    const r = pickContent(pool, { a: 1, b: 2 }, () => 0);
    expect(r).toEqual({ item: { id: 'c' }, repeated: false });
  });
  it('repeats the oldest when used up', () => {
    const r = pickContent(pool, { a: 5, b: 2, c: 9 });
    expect(r).toEqual({ item: { id: 'b' }, repeated: true });
    expect(pickContent([], {})).toBeNull();
  });
});

describe('useExerciseRunner', () => {
  it('runs the full lifecycle with pause time excluded', () => {
    let t = 0;
    const r = useExerciseRunner({ now: () => t, doc: null });
    r.intro(); r.startCountdown(); r.start();
    t = 1000; r.pause(); t = 5000; r.resume(); t = 6000;
    expect(r.elapsed()).toBe(2000);
    r.evaluate(); expect(r.elapsedMs).toBe(2000);
    r.showResult(); expect(r.state.value).toBe('result');
  });
  it('rejects invalid transitions and can abort', () => {
    const r = useExerciseRunner({ doc: null });
    expect(() => r.start()).toThrow();
    r.intro(); r.startCountdown(); r.start(); r.abort();
    expect(r.state.value).toBe('aborted');
    r.reset(); expect(r.state.value).toBe('idle');
  });
  it('pauses automatically when the tab is hidden', () => {
    const doc = new EventTarget(); doc.hidden = false;
    const r = useExerciseRunner({ doc });
    r.intro(); r.startCountdown(); r.start();
    doc.hidden = true; doc.dispatchEvent(new Event('visibilitychange'));
    expect(r.state.value).toBe('paused'); expect(r.autoPaused.value).toBe(true);
    r.dispose();
  });
  it('notifies listeners', () => {
    const r = useExerciseRunner({ doc: null }); const fn = vi.fn();
    r.on('running', fn); r.on('paused', fn); r.on('stop', fn);
    r.intro(); r.startCountdown(); r.start(); r.pause(); r.resume(); r.evaluate();
    expect(fn).toHaveBeenCalledTimes(4);
    r.setProgress(2); expect(r.progress.value).toBe(1);
  });
});

describe('storage', () => {
  it('stores results in IndexedDB and filters by exercise', async () => {
    const s = createResultStore({ dbName: 'test-a' });
    expect(await s.init()).toBe(true);
    await s.addResult({ id: '1', exerciseId: 'a', timestamp: 2 });
    await s.addResult({ id: '2', exerciseId: 'b', timestamp: 1 });
    expect((await s.listResults()).map((r) => r.id)).toEqual(['2', '1']);
    expect(await s.listResults('a')).toHaveLength(1);
    await s.markSeen('x', 5);
    expect(await s.seenMap()).toEqual({ x: 5 });
    await s.clearAll();
    expect(await s.listResults()).toHaveLength(0);
  });
  it('stores reactive objects (Vue proxies are not cloneable)', async () => {
    const s = createResultStore({ dbName: 'test-b' });
    await s.addResult(reactive({ id: 'r', exerciseId: 'a', timestamp: 1, params: reactive({ wpm: 250 }) }));
    expect((await s.listResults('a'))[0].params.wpm).toBe(250);
  });
  it('falls back to memory', async () => {
    const s = createResultStore({ forceMemory: true });
    expect(await s.init()).toBe(false);
    await s.addResult({ id: '1', exerciseId: 'a', timestamp: 2 });
    await s.markSeen('x', 5);
    expect(await s.listResults('a')).toHaveLength(1);
    expect(await s.seenMap()).toEqual({ x: 5 });
    await s.clearAll(); expect(await s.listResults()).toHaveLength(0);
  });
  it('falls back to memory when opening IndexedDB throws at once (sandboxed frame)', async () => {
    const real = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
    Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: { open() { throw new DOMException('denied', 'SecurityError'); } } });
    try {
      const s = createResultStore({ dbName: 'blocked' });
      await s.addResult({ id: 'm', exerciseId: 'a', timestamp: 1 });
      expect(s.persistent).toBe(false);
      expect(await s.listResults('a')).toHaveLength(1);
    } finally {
      Object.defineProperty(globalThis, 'indexedDB', real);
    }
  });
  it('merges saved json over defaults', () => {
    saveJson('k', { a: 2 });
    expect(loadJson('k', { a: 1, b: 3 })).toEqual({ a: 2, b: 3 });
    expect(loadJson('missing', { z: 1 })).toEqual({ z: 1 });
  });
  it('does not trust the shape of stored json', () => {
    localStorage.setItem('shape', '"abc"');
    expect(loadJson('shape', { a: 1 })).toEqual({ a: 1 });
    localStorage.setItem('shape', '[1,2]');
    expect(loadJson('shape', { a: 1 })).toEqual({ a: 1 });
    expect(loadJson('shape', null)).toEqual([1, 2]);
    localStorage.setItem('shape', '5');
    expect(loadJson('shape', null)).toBeNull();
    localStorage.setItem('shape', '{"__proto__":{"x":1},"a":2}');
    const out = loadJson('shape', { a: 1 });
    expect(out.a).toBe(2);
    expect(({}).x).toBeUndefined();
    expect(Object.keys(out)).toEqual(['a']);
  });
  it('validates imports', () => {
    const good = buildExport({ results: [{ id: 'x', exerciseId: 'reading-normal', timestamp: 10 }], seen: {}, appVersion: '1' });
    expect(validateImport(good)).toMatchObject({ ok: true, preview: { results: 1, from: 10, to: 10 } });
    expect(validateImport(null).ok).toBe(false);
    expect(validateImport({ schemaVersion: 9 }).ok).toBe(false);
    expect(validateImport({ schemaVersion: 1, results: 'x' }).ok).toBe(false);
    expect(validateImport({ schemaVersion: 1, results: [{}] }).ok).toBe(false);
    expect(validateImport({ schemaVersion: 1, results: [] }).preview.from).toBeNull();
  });
  it('rejects results with wrong field types and fills missing fields', () => {
    const bad = (extra) => validateImport({ schemaVersion: 1, results: [{ id: 'x', exerciseId: 'reading-normal', timestamp: 1, ...extra }] }).ok;
    expect(bad({ raw: 'x' })).toBe(false);
    expect(bad({ durationMs: 'x' })).toBe(false);
    expect(bad({ progressScore: NaN })).toBe(false);
    expect(bad({ level: '3' })).toBe(false);
    expect(bad({ raw: {}, durationMs: 5, progressScore: 1, level: null })).toBe(true);
    expect(sanitizeResult({ id: 'x' })).toMatchObject({ raw: {}, durationMs: 0 });
    expect(sanitizeResult({ raw: { a: 1 }, durationMs: -4 })).toMatchObject({ raw: { a: 1 }, durationMs: 0 });
  });
});

describe('sanitizeSettings', () => {
  it('replaces stored values of the wrong type with the default', async () => {
    const { sanitizeSettings, DEFAULT_SETTINGS } = await import('@/stores/settings.js');
    const out = sanitizeSettings({ ...DEFAULT_SETTINGS, fontSize: 'x', favorites: [1], helperWpm: [], theme: 'dark', planId: 'p1', volume: NaN });
    expect(out.fontSize).toBe(20);
    expect(out.favorites).toEqual([]);
    expect(out.helperWpm).toEqual(DEFAULT_SETTINGS.helperWpm);
    expect(out.volume).toBe(0.6);
    expect(out.theme).toBe('dark');
    expect(out.planId).toBe('p1');
  });
});

describe('sanitizeLevels', () => {
  it('keeps only entries with finite numbers', async () => {
    const { sanitizeLevels } = await import('@/stores/progress.js');
    expect(sanitizeLevels({ a: { level: 3, streak: 1 }, b: { level: 'x' }, c: null, d: { level: 2 } })).toEqual({ a: { level: 3, streak: 1 }, d: { level: 2, streak: 0 } });
  });
});
