import { describe, it, expect } from 'vitest';
import { categoryAverages, backupDue, recommendNext, series, goalFraction, DAY_MS } from '@/core/progressStats.js';

const ex = [
  { id: 'reading-normal', category: 'reading', scored: true },
  { id: 'reading-rsvp', category: 'reading', scored: true },
  { id: 'eye-a', category: 'eye', scored: true },
  { id: 'eye-b', category: 'eye', scored: false },
  { id: 'mem-a', category: 'memory', scored: true },
];
const run = (exerciseId, timestamp, progressScore = 50, extra = {}) => ({ exerciseId, timestamp, progressScore, ...extra });

describe('categoryAverages', () => {
  it('averages the last runs per exercise and ignores unscored exercises', () => {
    const results = [run('reading-rsvp', 1, 10), run('reading-rsvp', 2, 30), run('eye-a', 3, 80), run('eye-b', 4, 0)];
    expect(categoryAverages(results, ex)).toEqual({ reading: 20, eye: 80, memory: null });
  });
  it('only counts the newest runs', () => {
    const results = [run('eye-a', 1, 0), ...[2, 3, 4, 5, 6].map((t) => run('eye-a', t, 100))];
    expect(categoryAverages(results, ex, 5).eye).toBe(100);
  });
});

describe('backupDue', () => {
  const now = 100 * DAY_MS;
  it('is due after 14 days without export', () => {
    expect(backupDue({ lastExportAt: now - 15 * DAY_MS, firstRunAt: 0, resultCount: 3, now })).toBe(true);
    expect(backupDue({ lastExportAt: now - 13 * DAY_MS, firstRunAt: 0, resultCount: 3, now })).toBe(false);
  });
  it('counts from the first run when there was never an export', () => {
    expect(backupDue({ lastExportAt: null, firstRunAt: now - 20 * DAY_MS, resultCount: 1, now })).toBe(true);
    expect(backupDue({ lastExportAt: null, firstRunAt: now - 2 * DAY_MS, resultCount: 1, now })).toBe(false);
  });
  it('needs data and a start date', () => {
    expect(backupDue({ lastExportAt: null, firstRunAt: 0, resultCount: 0, now })).toBe(false);
    expect(backupDue({ lastExportAt: null, firstRunAt: null, resultCount: 5, now })).toBe(false);
  });
});

describe('recommendNext', () => {
  it('starts with the weekly test when due', () => {
    expect(recommendNext([], ex, { weeklyDue: true }).id).toBe('reading-normal');
  });
  it('picks the least practised category and its oldest exercise', () => {
    const results = [run('reading-rsvp', 5), run('reading-rsvp', 6), run('eye-a', 7)];
    expect(recommendNext(results, ex, { weeklyDue: false }).id).toBe('mem-a');
    const more = [...results, run('mem-a', 8)];
    expect(recommendNext(more, ex, { weeklyDue: false }).category).toBe('eye');
    expect(recommendNext(more, ex, { weeklyDue: false }).id).toBe('eye-b');
  });
  it('never recommends the weekly test as training', () => {
    expect(recommendNext([run('eye-a', 1), run('mem-a', 2)], ex, { weeklyDue: false }).id).toBe('reading-rsvp');
  });
});

describe('series and goal', () => {
  it('builds ordered points, drops repeated texts and invalid values', () => {
    const results = [run('x', 3, 1, { raw: 9 }), run('x', 1, 1, { raw: NaN }), run('x', 2, 1, { raw: 5, repeated: true }), run('x', 0, 1, { raw: 7 })];
    expect(series(results, 'x', (r) => r.raw)).toEqual([{ t: 0, v: 7 }, { t: 3, v: 9 }]);
  });
  it('limits the goal fraction to 0..1', () => {
    expect(goalFraction(7.5, 15)).toBe(0.5);
    expect(goalFraction(30, 15)).toBe(1);
    expect(goalFraction(5, 0)).toBe(0);
  });
});
