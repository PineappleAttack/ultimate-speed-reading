import { describe, it, expect } from 'vitest';
import { categoryAverages, backupDue, recommendNext, series, goalFraction, DAY_MS, comprehensionSeries, activityByDay, longestStreak } from '@/core/progressStats.js';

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

describe('comprehensionSeries', () => {
  it('keeps reading runs with valid comprehension as percent, oldest first', () => {
    const results = [
      run('reading-rsvp', 3, 1, { raw: { comprehension: 0.8 } }),
      run('reading-rsvp', 1, 1, { raw: { comprehension: 0.55 } }),
      run('reading-rsvp', 2, 1, { raw: { comprehension: 0.9 }, repeated: true }),
      run('reading-normal', 4, 1, { raw: { comprehension: 1, assisted: true } }),
      run('reading-normal', 5, 1, { raw: {} }),
      run('eye-a', 6, 1, { raw: { comprehension: 1 } }),
    ];
    expect(comprehensionSeries(results, ex)).toEqual([{ t: 1, v: 55 }, { t: 3, v: 80 }]);
  });
});

describe('activityByDay and longestStreak', () => {
  const noon = (y, m, d) => new Date(y, m - 1, d, 12).getTime();
  const at = (ts, durationMs = 60000) => ({ exerciseId: 'x', timestamp: ts, durationMs });
  it('returns one entry per day ending today with summed minutes', () => {
    const now = noon(2026, 3, 10);
    const days = activityByDay([at(noon(2026, 3, 10), 120000), at(noon(2026, 3, 10), 60000), at(noon(2026, 3, 8))], 3, now);
    expect(days.map((d) => d.key)).toEqual(['2026-03-08', '2026-03-09', '2026-03-10']);
    expect(days.map((d) => d.runs)).toEqual([1, 0, 2]);
    expect(days[2].minutes).toBe(3);
  });
  it('handles a missing duration', () => {
    const days = activityByDay([{ exerciseId: 'x', timestamp: noon(2026, 3, 10) }], 1, noon(2026, 3, 10));
    expect(days[0]).toMatchObject({ runs: 1, minutes: 0 });
  });
  it('finds the longest streak of consecutive days', () => {
    expect(longestStreak([])).toBe(0);
    const r = [noon(2026, 1, 1), noon(2026, 1, 2), noon(2026, 1, 2), noon(2026, 1, 3), noon(2026, 1, 5), noon(2026, 1, 6)].map((t) => at(t));
    expect(longestStreak(r)).toBe(3);
  });
});

import { currentStreak, isValidTime, dailyReminderDue } from '@/core/progressStats.js';

describe('daily goal reminder and streak', () => {
  const at = (d, h = 12) => new Date(2026, 5, d, h, 0).getTime();
  it('counts the streak, allowing today to be open', () => {
    const rs = [at(10), at(11), at(12)].map((timestamp) => ({ timestamp }));
    expect(currentStreak(rs, at(12, 20))).toBe(3);
    expect(currentStreak(rs, at(13, 8))).toBe(3);
    expect(currentStreak(rs, at(14, 8))).toBe(0);
    expect(currentStreak([], at(14))).toBe(0);
  });
  it('validates HH:MM', () => {
    expect(isValidTime('18:00')).toBe(true);
    expect(isValidTime('24:00')).toBe(false);
    expect(isValidTime('')).toBe(false);
    expect(isValidTime(null)).toBe(false);
  });
  it('is due after the time while the goal is open', () => {
    const base = { enabled: true, time: '18:00', minutes: 5, goalMin: 15, now: at(12, 19) };
    expect(dailyReminderDue(base)).toBe(true);
    expect(dailyReminderDue({ ...base, now: at(12, 9) })).toBe(false);
    expect(dailyReminderDue({ ...base, minutes: 15 })).toBe(false);
    expect(dailyReminderDue({ ...base, enabled: false })).toBe(false);
    expect(dailyReminderDue({ ...base, goalMin: 0 })).toBe(false);
    expect(dailyReminderDue({ ...base, time: 'x' })).toBe(false);
  });
});
