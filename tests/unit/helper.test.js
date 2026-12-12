import { describe, it, expect } from 'vitest';
import { openDB } from 'idb';
import {
  normalizeText, decodeBytes, buildDocument, guessLang, titleFromText, readTextFile, ImportError,
  MAX_CHARS, MAX_FILE_BYTES,
} from '@/core/helper/importText.js';
import {
  prepareText, pageOf, paragraphsOf, buildSteps, applyRamp, prevSentenceStart, nextSentenceStart,
  percentOf, speedCap, isFlashMode, MODES, FAST_RSVP_WPM,
} from '@/core/helper/readerModel.js';
import { createResultStore, buildExport, validateImport } from '@/core/storage.js';
import { stepSpeed } from '@/core/liveSpeed.js';
import { buildRsvpSchedule } from '@/engines/RsvpEngine.js';

const bytes = (...b) => new Uint8Array(b);
const enc = (s) => new TextEncoder().encode(s);
const sample = 'Das ist der erste Satz. Und hier kommt der zweite, etwas längere Satz. Dritter Satz!\n\nNeuer Absatz mit einigen Wörtern darin.';

describe('normalizeText', () => {
  it('unifies line breaks and keeps blank lines as paragraphs', () => {
    expect(normalizeText('a b\r\nc d\r\n\r\n\r\n\r\ne f')).toBe('a b c d\n\ne f');
  });
  it('joins words split by a hyphen at a line end, but not dashes before capitals', () => {
    expect(normalizeText('Geschwindig-\nkeit zählt')).toBe('Geschwindigkeit zählt');
    expect(normalizeText('Nord-\nSüd')).toBe('Nord- Süd');
  });
  it('removes BOM, soft hyphens and control characters', () => {
    expect(normalizeText('﻿Ein­wort\u0007 hier')).toBe('Einwort hier');
  });
});

describe('decodeBytes', () => {
  it('reads UTF-8, with and without BOM', () => {
    expect(decodeBytes(enc('Grüße')).encoding).toBe('utf-8');
    expect(decodeBytes(enc('Grüße')).text).toBe('Grüße');
    const bom = new Uint8Array([0xEF, 0xBB, 0xBF, ...enc('Grüße')]);
    expect(decodeBytes(bom).text.replace('﻿', '')).toBe('Grüße');
  });
  it('reads UTF-16 by its BOM', () => {
    expect(decodeBytes(bytes(0xFF, 0xFE, 0x41, 0x00, 0xFC, 0x00)).text.replace('﻿', '')).toBe('Aü');
    expect(decodeBytes(bytes(0xFE, 0xFF, 0x00, 0x41, 0x00, 0xFC)).encoding).toBe('utf-16be');
  });
  it('falls back to windows-1252 when the bytes are not valid UTF-8 (old German files)', () => {
    const r = decodeBytes(bytes(0x4D, 0xFC, 0x6C, 0x6C, 0x65, 0x72, 0x20, 0xDF)); // "Müller ß"
    expect(r.encoding).toBe('windows-1252');
    expect(r.text).toBe('Müller ß');
  });
  it('honours a forced encoding', () => {
    expect(decodeBytes(bytes(0xFC), 'windows-1252').text).toBe('ü');
  });
});

describe('buildDocument', () => {
  it('builds a one-chapter document with counts, language and title', () => {
    const d = buildDocument({ text: sample, source: 'paste', now: 1000 });
    expect(d.source).toBe('paste');
    expect(d.addedAt).toBe(1000);
    expect(d.wordCount).toBe(21);
    expect(d.lang).toBe('de');
    expect(d.chapters).toHaveLength(1);
    expect(d.title).toBe('Das ist der erste Satz. Und');
    expect(d.id).toMatch(/^t-/);
  });
  it('uses the given title, else the file name', () => {
    expect(buildDocument({ title: ' Mein Text ', text: sample, source: 'paste' }).title).toBe('Mein Text');
    expect(buildDocument({ text: sample, source: 'txt', fileName: 'buch.kapitel1.txt' }).title).toBe('buch.kapitel1');
  });
  it('rejects too short and too long texts with a code', () => {
    expect(() => buildDocument({ text: 'zu kurz', source: 'paste' })).toThrow(ImportError);
    try { buildDocument({ text: 'zu kurz', source: 'paste' }); } catch (e) { expect(e.code).toBe('tooShort'); }
    try { buildDocument({ text: 'wort '.repeat(MAX_CHARS / 4), source: 'paste' }); } catch (e) { expect(e.code).toBe('tooLong'); }
  });
  it('guesses English and German', () => {
    expect(guessLang('The cat is on the mat and it was for the best that they are with us')).toBe('en');
    expect(guessLang(sample)).toBe('de');
  });
  it('shortens long titles', () => {
    expect(titleFromText('a'.repeat(100))).toHaveLength(48);
  });
});

describe('readTextFile', () => {
  it('rejects files over the size limit before reading them', async () => {
    const f = { size: MAX_FILE_BYTES + 1, name: 'x.txt', arrayBuffer: () => { throw new Error('must not read'); } };
    await expect(readTextFile(f)).rejects.toMatchObject({ code: 'fileTooBig' });
  });
  it('decodes a file', async () => {
    const buf = enc('Grüße aus Köln').buffer;
    const r = await readTextFile({ size: buf.byteLength, name: 'x.txt', arrayBuffer: async () => buf });
    expect(r.text).toBe('Grüße aus Köln');
  });
});

describe('readerModel', () => {
  const words = (n) => Array.from({ length: n }, (_, i) => `wort${i}${i % 10 === 9 ? '.' : ''}`).join(' ');
  it('splits a long text into pages that cover every token once', () => {
    const { toks, pages } = prepareText(words(1500));
    expect(toks).toHaveLength(1500);
    expect(pages[0].start).toBe(0);
    expect(pages.at(-1).end).toBe(1500);
    pages.forEach((p, i) => { if (i) expect(p.start).toBe(pages[i - 1].end); });
    expect(pages.length).toBeGreaterThan(2);
  });
  it('finds the page of an index, also at the edges', () => {
    const { pages } = prepareText(words(1500));
    expect(pageOf(pages, 0)).toBe(0);
    expect(pageOf(pages, pages[1].start)).toBe(1);
    expect(pageOf(pages, pages[1].end - 1)).toBe(1);
    expect(pageOf(pages, 99999)).toBe(pages.length - 1);
    expect(pageOf(pages, -5)).toBe(0);
  });
  it('renders paragraphs with global token indexes', () => {
    const { toks } = prepareText(sample);
    const ps = paragraphsOf(toks, 0, toks.length);
    expect(ps).toHaveLength(2);
    expect(ps[1][0].i).toBe(ps[0].length);
  });
  it('builds steps from a position, covering every token without gaps', () => {
    const { toks } = prepareText(sample);
    const { steps, durations } = buildSteps(toks, 3, toks.length, { wpm: 300, size: 3 });
    expect(steps[0].a).toBe(3);
    steps.forEach((s, i) => { if (i) expect(s.a).toBe(steps[i - 1].b); });
    expect(steps.at(-1).b).toBe(toks.length);
    expect(durations).toHaveLength(steps.length);
    expect(steps.every((s) => s.words === s.b - s.a)).toBe(true);
  });
  it('gives the same timing as the exercise engine for the same text', () => {
    const { toks } = prepareText(sample);
    const mine = buildSteps(toks, 0, toks.length, { wpm: 300, size: 1 }).durations;
    expect(mine).toEqual(buildRsvpSchedule(sample, { wpm: 300, chunkSize: 1 }).durations);
  });
  it('ramps up from 80 percent to full speed over 30 seconds', () => {
    const d = applyRamp(Array(200).fill(400));
    expect(d[0]).toBe(500);
    expect(d.at(-1)).toBe(400);
    expect(d.every((x, i) => i === 0 || x <= d[i - 1])).toBe(true);
  });
  it('jumps by sentences', () => {
    const { toks } = prepareText(sample);
    const second = nextSentenceStart(toks, 0);
    expect(second).toBe(5);
    expect(nextSentenceStart(toks, second)).toBe(13);
    expect(prevSentenceStart(toks, 8)).toBe(5); // mid-sentence: start of this one
    expect(prevSentenceStart(toks, 5)).toBe(0); // at a start: the one before
    expect(prevSentenceStart(toks, 0)).toBe(0);
    expect(nextSentenceStart(toks, toks.length - 1)).toBe(toks.length - 1);
  });
  it('computes percent and the speed cap', () => {
    expect(percentOf(0, 100)).toBe(0);
    expect(percentOf(99, 100)).toBe(100);
    expect(percentOf(0, 1)).toBe(0);
    expect(speedCap('rsvp', false, 1200)).toBe(FAST_RSVP_WPM);
    expect(speedCap('chunks', true, 1200)).toBe(1200);
    expect(speedCap('pacer', false, 1200)).toBe(1200);
    expect(isFlashMode('column')).toBe(false);
    expect(MODES).toHaveLength(6);
    expect(stepSpeed(600, 1, 600)).toBe(600);
  });
});

describe('storage v2: texts', () => {
  const doc = (id, addedAt = 1) => ({ id, title: `T ${id}`, lang: 'de', source: 'paste', addedAt, wordCount: 3, chars: 11, chapters: [{ title: 'a', text: 'eins zwei drei' }] });

  for (const [name, opts] of [['IndexedDB', { dbName: 'helper-a' }], ['memory', { forceMemory: true }]]) {
    it(`stores texts, progress and sessions (${name})`, async () => {
      const s = createResultStore(opts);
      await s.init();
      await s.addText(doc('a', 1)); await s.addText(doc('b', 2));
      expect((await s.listTexts()).map((t) => t.id)).toEqual(['b', 'a']);
      expect((await s.listTexts())[0].chapters).toBeUndefined(); // list stays light
      expect((await s.getText('a')).chapters[0].text).toBe('eins zwei drei');
      expect(await s.getText('none')).toBeNull();
      await s.renameText('a', 'Neu');
      expect((await s.getText('a')).title).toBe('Neu');
      await s.saveProgress({ textId: 'a', index: 42, total: 100 });
      expect((await s.getProgress('a')).index).toBe(42);
      expect(Object.keys(await s.progressMap())).toEqual(['a']);
      await s.addHelperSession({ id: 'x', textId: 'a', timestamp: 1, words: 10, ms: 1000 });
      await s.addHelperSession({ id: 'y', textId: 'b', timestamp: 2, words: 5, ms: 1000 });
      expect(await s.listHelperSessions()).toHaveLength(2);
      await s.deleteText('a');
      expect(await s.getText('a')).toBeNull();
      expect(await s.getProgress('a')).toBeNull();
      expect((await s.listHelperSessions()).map((x) => x.id)).toEqual(['y']);
      await s.clearTexts();
      expect(await s.listTexts()).toHaveLength(0);
    });
  }

  it('clearAll also removes the texts, but results are not touched by clearTexts', async () => {
    const s = createResultStore({ dbName: 'helper-b' });
    await s.addResult({ id: 'r', exerciseId: 'a', timestamp: 1 });
    await s.addText(doc('a'));
    await s.clearTexts();
    expect(await s.listResults()).toHaveLength(1);
    await s.addText(doc('a'));
    await s.clearAll();
    expect(await s.listTexts()).toHaveLength(0);
    expect(await s.listResults()).toHaveLength(0);
  });

  it('keeps old results when the database is upgraded from version 1', async () => {
    const old = await openDB('helper-migrate', 1, {
      upgrade(db) {
        const r = db.createObjectStore('results', { keyPath: 'id' });
        r.createIndex('exerciseId', 'exerciseId'); r.createIndex('timestamp', 'timestamp');
        db.createObjectStore('seenContent', { keyPath: 'contentId' });
      },
    });
    await old.put('results', { id: 'keep', exerciseId: 'reading-rsvp', timestamp: 5 });
    old.close();
    const s = createResultStore({ dbName: 'helper-migrate' });
    expect((await s.listResults()).map((r) => r.id)).toEqual(['keep']);
    await s.addText(doc('n'));
    expect(await s.listTexts()).toHaveLength(1);
  });
});

describe('export and import of texts', () => {
  const base = { settings: {}, results: [], seen: {}, appVersion: '1' };
  it('leaves texts out unless asked', () => {
    expect(buildExport(base).texts).toBeUndefined();
    expect(buildExport({ ...base, texts: [] }).texts).toBeUndefined();
    expect(buildExport({ ...base, texts: [{ id: 'a' }] }).texts).toHaveLength(1);
  });
  it('validates texts in an import file', () => {
    const good = { ...buildExport(base), texts: [{ id: 'a', title: 'T', chapters: [{ text: 'x y z' }] }] };
    expect(validateImport(good)).toMatchObject({ ok: true, preview: { texts: 1 } });
    expect(validateImport({ ...good, texts: [{ id: 'a' }] }).ok).toBe(false);
    expect(validateImport({ ...good, texts: 'nope' }).ok).toBe(false);
    expect(validateImport(buildExport(base)).preview.texts).toBe(0);
  });
});

describe('import hardening', () => {
  const base = { schemaVersion: 1, results: [] };
  it('rejects bad seen maps and oversized lists', () => {
    expect(validateImport({ ...base, seen: { a: 'x' } }).ok).toBe(false);
    expect(validateImport({ ...base, seen: [1] }).ok).toBe(false);
    expect(validateImport({ ...base, seen: { a: 5 } }).ok).toBe(true);
    const texts = Array.from({ length: 501 }, (_, i) => ({ id: `t${i}`, title: 'x', chapters: [{ text: 'a' }] }));
    expect(validateImport({ ...base, texts }).ok).toBe(false);
  });
});
