import { describe, it, expect } from 'vitest';
import { evaluateAchievements, earnedIds, pendingAchievements, streakReachedAt, RELAX_IDS } from '@/core/achievements.js';
import { exercises } from '@/exercises/registry.js';
import de from '@/i18n/de.json';
import en from '@/i18n/en.json';

const DAY = 86400000;
const base = new Date(2026, 0, 1, 10).getTime();
const run = (exerciseId, day, extra = {}) => ({ id: `${exerciseId}-${day}-${Math.random()}`, exerciseId, timestamp: base + day * DAY, durationMs: 1000, raw: {}, ...extra });
const get = (list, id) => list.find((a) => a.id === id);
const ev = (results) => evaluateAchievements(results, exercises);

describe('achievements', () => {
  it('earns nothing without results', () => {
    const list = ev([]);
    expect(earnedIds(list)).toEqual([]);
    expect(list.length).toBeGreaterThan(15);
  });

  it('first run and explorer use the time of the run that earned them', () => {
    const list = ev([run('reading-rsvp', 0), run('eye-schulte', 1), run('memory-digits', 3)]);
    expect(get(list, 'firstRun').earnedAt).toBe(base);
    expect(get(list, 'explorer').earnedAt).toBe(base + 3 * DAY);
    expect(get(ev([run('reading-rsvp', 0), run('eye-schulte', 1)]), 'explorer').earnedAt).toBeNull();
  });

  it('counts training days, not runs', () => {
    const results = [run('reading-rsvp', 0), run('reading-rsvp', 0), run('reading-rsvp', 2), run('reading-rsvp', 5)];
    const list = ev(results);
    expect(get(list, 'days-3').earnedAt).toBe(base + 5 * DAY);
    expect(get(list, 'days-7').earnedAt).toBeNull();
  });

  it('finds when a streak was first reached and keeps it after the streak broke', () => {
    const results = [0, 1, 2, 3, 10].map((d) => run('reading-rsvp', d));
    expect(streakReachedAt(results, 3)).toBe(base + 2 * DAY);
    expect(streakReachedAt(results, 5)).toBeNull();
    expect(get(ev(results), 'streak-3').earnedAt).toBe(base + 2 * DAY);
  });

  it('counts a level-up per exercise above its start level', () => {
    const adaptive = exercises.filter((e) => e.adaptive);
    const [a, b] = adaptive;
    const list = ev([run(a.id, 0, { level: a.startLevel }), run(a.id, 1, { level: a.startLevel + 1 }), run(a.id, 2, { level: a.startLevel + 2 }), run(b.id, 4, { level: b.startLevel + 1 })]);
    expect(get(list, 'levels-1').earnedAt).toBe(base + DAY);
    expect(get(list, 'levels-5').earnedAt).toBeNull();
    expect(get(ev([run(a.id, 0, { level: a.startLevel })]), 'levels-1').earnedAt).toBeNull();
  });

  it('ignores repeated and assisted runs for comprehension', () => {
    const list = ev([
      run('reading-rsvp', 0, { repeated: true, raw: { comprehension: 1 } }),
      run('reading-rsvp', 1, { raw: { comprehension: 1, assisted: true } }),
      run('reading-rsvp', 2, { raw: { comprehension: 0.85 } }),
      run('eye-schulte', 3, { raw: { comprehension: 1 } }),
    ]);
    expect(get(list, 'comprehension-80').earnedAt).toBe(base + 2 * DAY);
    expect(get(list, 'comprehension-90').earnedAt).toBeNull();
    expect(get(list, 'comprehension-100').earnedAt).toBeNull();
  });

  it('measures speed gain against the first valid baseline run', () => {
    const r = (day, wpm, extra = {}) => run('reading-normal', day, { passed: true, raw: { transferWpm: wpm }, ...extra });
    const list = ev([r(0, 200), r(1, 210, { repeated: true }), r(2, 230), r(3, 260), r(4, 400, { passed: false })]);
    expect(get(list, 'firstBaseline').earnedAt).toBe(base);
    expect(get(list, 'gain-10').earnedAt).toBe(base + 2 * DAY);
    expect(get(list, 'gain-25').earnedAt).toBe(base + 3 * DAY);
    expect(get(list, 'gain-50').earnedAt).toBeNull();
    expect(get(ev([r(0, 200)]), 'gain-10').earnedAt).toBeNull();
  });

  it('counts eye comfort sessions', () => {
    const ids = exercises.map((e) => e.id);
    RELAX_IDS.forEach((id) => expect(ids).toContain(id));
    const results = Array.from({ length: 10 }, (_, i) => run(RELAX_IDS[i % 5], i));
    const list = ev(results);
    expect(get(list, 'relax-1').earnedAt).toBe(base);
    expect(get(list, 'relax-10').earnedAt).toBe(base + 9 * DAY);
    expect(get(list, 'relax-25').earnedAt).toBeNull();
  });

  it('only announces what is new', () => {
    const list = ev([run('reading-rsvp', 0)]);
    expect(pendingAchievements(list, null)).toEqual([]);
    expect(pendingAchievements(list, 'junk')).toEqual([]);
    expect(pendingAchievements(list, []).map((a) => a.id)).toEqual(['firstRun']);
    expect(pendingAchievements(list, ['firstRun'])).toEqual([]);
  });

  it('has German and English texts for every achievement', () => {
    for (const a of ev([])) {
      for (const dict of [de, en]) {
        for (const key of [a.titleKey, a.descKey]) {
          expect(key.split('.').reduce((o, k) => o?.[k], dict), key).toBeTruthy();
        }
      }
    }
  });
});
