import { describe, it, expect } from 'vitest';
import {
  validateImport, sanitizeResult, buildExport, isBoundedJson, IMPORT_LIMITS, MAX_IMPORT_RESULTS, MAX_IMPORT_TEXTS,
} from '@/core/storage.js';
import de from '@/i18n/de.json';
import en from '@/i18n/en.json';

const result = (extra = {}) => ({ id: 'r1', exerciseId: 'reading-normal', timestamp: 1_700_000_000_000, ...extra });
const file = (extra = {}) => ({ schemaVersion: 1, results: [result()], ...extra });
const text = (extra = {}) => ({ id: 't1', title: 'T', chapters: [{ title: 'c', text: 'hello world' }], ...extra });
const get = (o, path) => path.split('.').reduce((a, k) => a?.[k], o);

describe('validateImport: compatibility', () => {
  it('accepts an old backup with settings, extra result fields and texts', () => {
    const old = file({
      exportedAt: 1, appVersion: '0.9.0', settings: { lang: 'de', anything: 1 }, seen: { a: 5 },
      results: [result({ level: 2, params: { wpm: 300 }, raw: { comprehension: 80 }, passed: true, progressScore: 55.5, contentId: null, repeated: false, durationMs: 4000, appVersion: '0.9.0' })],
      texts: [text({ author: 'A' })],
    });
    expect(validateImport(old).ok).toBe(true);
  });
  it('does not put settings in new exports', () => {
    expect(buildExport({ settings: { a: 1 }, results: [], seen: {}, appVersion: '1' })).not.toHaveProperty('settings');
    expect(validateImport(buildExport({ results: [result()], seen: {}, appVersion: '1' })).ok).toBe(true);
  });
});

describe('validateImport: malformed input', () => {
  it.each([null, undefined, 5, 'x', [], [file()]])('rejects a non-object top level (%j)', (v) => {
    expect(validateImport(v)).toMatchObject({ ok: false, errorKey: 'settings.importError.notObject' });
  });
  it('reports version and missing or oversized lists with keys', () => {
    expect(validateImport({ schemaVersion: 2, results: [] })).toMatchObject({ errorKey: 'settings.importError.version', errorParams: { v: '2' } });
    expect(validateImport({ schemaVersion: { a: 1 }, results: [] }).errorParams.v).toBe('?');
    expect(validateImport({ schemaVersion: 1 }).errorKey).toBe('settings.importError.noResults');
    expect(validateImport(file({ results: new Array(MAX_IMPORT_RESULTS + 1).fill(result()) })).errorKey).toBe('settings.importError.tooManyResults');
    expect(validateImport(file({ texts: new Array(MAX_IMPORT_TEXTS + 1).fill(text()) })).errorKey).toBe('settings.importError.tooManyTexts');
  });
  it.each([
    ['unknown exercise id', { exerciseId: 'nope' }],
    ['empty id', { id: '' }],
    ['numeric id', { id: 5 }],
    ['over-long id', { id: 'x'.repeat(IMPORT_LIMITS.idChars + 1) }],
    ['string timestamp', { timestamp: '1' }],
    ['negative timestamp', { timestamp: -1 }],
    ['timestamp far in the future', { timestamp: 9e15 }],
    ['Infinity timestamp', { timestamp: Infinity }],
    ['negative duration', { durationMs: -1 }],
    ['absurd duration', { durationMs: 1e12 }],
    ['huge score', { progressScore: 1e9 }],
    ['negative level', { level: -1 }],
    ['array raw', { raw: [] }],
    ['non-boolean passed', { passed: 'yes' }],
    ['long appVersion', { appVersion: 'x'.repeat(41) }],
    ['long contentId', { contentId: 'x'.repeat(IMPORT_LIMITS.idChars + 1) }],
  ])('rejects a result with %s', (_n, extra) => {
    expect(validateImport(file({ results: [result(extra)] })).errorKey).toBe('settings.importError.result');
  });
  it('rejects non-object results', () => {
    for (const bad of [null, 5, 'x', []]) expect(validateImport(file({ results: [bad] })).ok).toBe(false);
  });
  it('rejects a damaged seen map', () => {
    for (const seen of [[], 'x', { a: 'b' }, { a: -1 }, { a: NaN }, { ['k'.repeat(300)]: 1 }]) {
      expect(validateImport(file({ seen })).errorKey).toBe('settings.importError.seen');
    }
  });
  it('rejects damaged texts', () => {
    for (const texts of ['x', {}, [null], [text({ id: '' })], [text({ chapters: 'x' })], [text({ chapters: [{ text: 5 }] })], [text({ title: 'x'.repeat(501) })]]) {
      expect(validateImport(file({ texts })).errorKey).toBe('settings.importError.text');
    }
  });
});

describe('validateImport: oversized and hostile input', () => {
  it('rejects deeply nested raw data', () => {
    let deep = {};
    for (let i = 0; i < 50; i++) deep = { a: deep };
    expect(validateImport(file({ results: [result({ raw: deep })] })).ok).toBe(false);
  });
  it('rejects raw data with too many nodes or very long strings', () => {
    expect(validateImport(file({ results: [result({ raw: { list: new Array(IMPORT_LIMITS.jsonNodes + 1).fill(1) } })] })).ok).toBe(false);
    expect(validateImport(file({ results: [result({ raw: { s: 'x'.repeat(IMPORT_LIMITS.stringChars + 1) } })] })).ok).toBe(false);
  });
  it('rejects prototype-polluting keys from JSON.parse', () => {
    const evil = JSON.parse('{"schemaVersion":1,"results":[{"id":"a","exerciseId":"reading-normal","timestamp":1,"raw":{"__proto__":{"x":1}}}]}');
    expect(validateImport(evil).ok).toBe(false);
    expect(validateImport(JSON.parse('{"schemaVersion":1,"results":[],"seen":{"__proto__":1}}')).ok).toBe(false);
    expect({}.x).toBeUndefined();
  });
  it('rejects a seen map with too many entries', () => {
    const seen = {};
    for (let i = 0; i <= IMPORT_LIMITS.seenEntries; i++) seen[`k${i}`] = 1;
    expect(validateImport(file({ seen })).errorKey).toBe('settings.importError.tooManySeen');
  });
  it('rejects texts with too many chapters or too many characters', () => {
    const many = new Array(IMPORT_LIMITS.textChapters + 1).fill({ text: 'a' });
    expect(validateImport(file({ texts: [text({ chapters: many })] })).ok).toBe(false);
    const big = 'a'.repeat(1_500_000);
    expect(validateImport(file({ texts: [text({ chapters: [{ text: big }, { text: big }] })] })).ok).toBe(false);
  });
  it('never trusts cyclic or non-JSON values', () => {
    const cyc = {}; cyc.self = cyc;
    expect(isBoundedJson(cyc)).toBe(false);
    expect(isBoundedJson({ f: () => 1 })).toBe(false);
    expect(isBoundedJson({ n: NaN })).toBe(false);
    expect(isBoundedJson({ a: [1, 'x', null, true, { b: 2 }] })).toBe(true);
  });
});

describe('sanitizeResult', () => {
  it('drops unknown fields and fills raw and durationMs', () => {
    const out = sanitizeResult(result({ level: 1, evil: 'x', $where: 1 }));
    expect(out).toEqual({ id: 'r1', exerciseId: 'reading-normal', timestamp: 1_700_000_000_000, level: 1, raw: {}, durationMs: 0 });
  });
});

describe('import error texts', () => {
  const keys = ['notObject', 'version', 'noResults', 'tooManyResults', 'result', 'seen', 'tooManySeen', 'tooManyTexts', 'text'];
  it('exist in German and English', () => {
    for (const k of keys) {
      expect(get(de, `settings.importError.${k}`), k).toBeTruthy();
      expect(get(en, `settings.importError.${k}`), k).toBeTruthy();
    }
  });
});
