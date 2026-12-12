import { describe, it, expect } from 'vitest';
import {
  buildClockRounds, ringPosition, clockDistance, clockScore, CLOCK_SLOTS, buildGapTrials, GAP_DIRECTIONS, buildDoubleTrials, scoreDouble,
} from '@/engines/ScanEngine.js';
import {
  buildUpdating, scoreUpdating, buildPlacements, buildOrderList, scoreOrder,
} from '@/engines/WorkingMemoryEngine.js';
import { getExercise, scoreRun } from '@/exercises/registry.js';

describe('clock jumps (E12)', () => {
  it('moves 1 to 3 places per jump, ends where the path ends, and is seeded', () => {
    const rounds = buildClockRounds(5, { rounds: 8, jumps: 6 });
    expect(rounds).toHaveLength(8);
    for (const r of rounds) {
      expect(r.path).toHaveLength(7);
      expect(r.end).toBe(r.path.at(-1));
      for (let i = 1; i < r.path.length; i++) {
        const d = clockDistance(r.path[i - 1], r.path[i]);
        expect(d).toBeGreaterThanOrEqual(1);
        expect(d).toBeLessThanOrEqual(3);
      }
      expect(r.path.every((p) => p >= 0 && p < CLOCK_SLOTS)).toBe(true);
    }
    expect(buildClockRounds(5, { rounds: 8, jumps: 6 })).toEqual(rounds);
  });
  it('measures distance around the clock and scores neighbours half', () => {
    expect(clockDistance(11, 0)).toBe(1);
    expect(clockDistance(0, 6)).toBe(6);
    expect(clockDistance(2, 10)).toBe(4);
    expect(clockScore(4, 4)).toBe(1);
    expect(clockScore(0, 11)).toBe(0.5);
    expect(clockScore(0, 5)).toBe(0);
  });
});

describe('ring positions on a 12-place clock', () => {
  it('spaces twelve places evenly, 0 at the top and 3 on the right', () => {
    expect(ringPosition(0, 1, 12).y).toBeCloseTo(-1);
    expect(ringPosition(3, 1, 12).x).toBeCloseTo(1);
    expect(ringPosition(6, 1, 12).y).toBeCloseTo(1);
    expect(ringPosition(2, 1).x).toBeCloseTo(1); // the default stays eight places
  });
});

describe('gap ring (E13)', () => {
  it('uses four directions and never repeats one in a row', () => {
    const t = buildGapTrials(3, 40);
    expect(t).toHaveLength(40);
    expect(t.every((x) => GAP_DIRECTIONS.includes(x.gap))).toBe(true);
    expect(t.some((x, i) => i > 0 && x.gap === t[i - 1].gap)).toBe(false);
    expect(new Set(t.map((x) => x.gap)).size).toBe(4);
  });
});

describe('double task (E14)', () => {
  it('has one shape and one of eight spokes per trial; each half is worth half', () => {
    const t = buildDoubleTrials(9, { trials: 20 });
    expect(t).toHaveLength(20);
    expect(t.every((x) => ['circle', 'square'].includes(x.shape) && x.slot >= 0 && x.slot < 8)).toBe(true);
    const one = { shape: 'circle', slot: 3 };
    expect(scoreDouble(one, 'circle', 3)).toBe(1);
    expect(scoreDouble(one, 'circle', 4)).toBe(0.5);
    expect(scoreDouble(one, 'square', 3)).toBe(0.5);
    expect(scoreDouble(one, 'square', 4)).toBe(0);
  });
});

describe('box updating (M12)', () => {
  it('tracks the final values and never goes below 0 or above 20', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const t = buildUpdating(seed, { boxes: 4, updates: 8 });
      const v = [...t.start];
      for (const u of t.updates) { v[u.box] += u.delta; expect(v[u.box]).toBeGreaterThanOrEqual(0); expect(v[u.box]).toBeLessThanOrEqual(20); }
      expect(v).toEqual(t.final);
      expect(t.updates.some((u, i) => i > 0 && u.box === t.updates[i - 1].box)).toBe(false);
      expect(t.names).toEqual(['A', 'B', 'C', 'D']);
    }
  });
  it('scores each box and accepts text or numbers', () => {
    expect(scoreUpdating([5, 7, 2], ['5', 7, ''])).toEqual({ correct: 2, total: 3 });
    expect(scoreUpdating([5, 7, 2], [])).toEqual({ correct: 0, total: 3 });
  });
});

describe('place memory (M13)', () => {
  it('puts distinct objects on distinct cells', () => {
    const p = buildPlacements(4, { rows: 3, cols: 4, objects: 6 });
    expect(p).toHaveLength(6);
    expect(new Set(p.map((x) => x.name)).size).toBe(6);
    expect(new Set(p.map((x) => x.cell)).size).toBe(6);
    expect(p.every((x) => x.cell >= 0 && x.cell < 12)).toBe(true);
  });
});

describe('order memory (M14)', () => {
  it('shows a different order than the study order', () => {
    for (const seed of [1, 2, 3, 4]) {
      const { words, shuffled } = buildOrderList(seed, 6);
      expect([...shuffled].sort()).toEqual([...words].sort());
      expect(shuffled).not.toEqual(words);
    }
  });
  it('scores pairwise order: perfect 1, reversed 0, partial in between', () => {
    const w = ['a', 'b', 'c', 'd'];
    expect(scoreOrder(w, ['a', 'b', 'c', 'd']).accuracy).toBe(1);
    expect(scoreOrder(w, ['d', 'c', 'b', 'a']).accuracy).toBe(0);
    expect(scoreOrder(w, ['a', 'c', 'b', 'd'])).toMatchObject({ right: 5, pairs: 6 });
    expect(scoreOrder(w, ['a', 'b']).right).toBe(1);
  });
});

describe('registry entries for E12-E14 and M12-M14', () => {
  const ids = ['eye-clock', 'eye-gap', 'eye-double', 'memory-updating', 'memory-places', 'memory-order'];
  it('are scored, adaptive and not flashing, with params for each level', () => {
    for (const id of ids) {
      const e = getExercise(id);
      expect(e, id).toBeTruthy();
      expect(e).toMatchObject({ scored: true, adaptive: true, flashing: false, content: null, minLevel: 1, maxLevel: 3 });
      for (let l = 1; l <= 3; l++) expect(() => e.paramsForLevel(l)).not.toThrow();
    }
  });
  it('keep every stimulus change under 3 per second', () => {
    for (let l = 1; l <= 3; l++) {
      expect(getExercise('eye-clock').paramsForLevel(l).jumpMs).toBeGreaterThanOrEqual(700);
      expect(getExercise('eye-gap').paramsForLevel(l).showMs).toBeGreaterThanOrEqual(500);
      expect(getExercise('eye-double').paramsForLevel(l).showMs).toBeGreaterThanOrEqual(400);
    }
  });
  it('get harder with the level', () => {
    const s = (id, l) => getExercise(id).paramsForLevel(l);
    expect(s('eye-clock', 3).jumpMs).toBeLessThan(s('eye-clock', 1).jumpMs);
    expect(s('eye-gap', 3).sizePx).toBeLessThan(s('eye-gap', 1).sizePx);
    expect(s('eye-double', 3).radius).toBeGreaterThan(s('eye-double', 1).radius);
    expect(s('memory-updating', 3).updates).toBeGreaterThan(s('memory-updating', 1).updates);
    expect(s('memory-places', 3).objects).toBeGreaterThan(s('memory-places', 1).objects);
    expect(s('memory-order', 3).count).toBeGreaterThan(s('memory-order', 1).count);
  });
  it('score 0 to 100 on their anchors and pass at their thresholds', () => {
    expect(scoreRun(getExercise('eye-gap'), { accuracy: 0.25 })).toBe(0);
    expect(scoreRun(getExercise('eye-gap'), { accuracy: 0.95 })).toBe(100);
    expect(scoreRun(getExercise('eye-double'), { accuracy: 0.6 })).toBe(50);
    expect(scoreRun(getExercise('memory-order'), { accuracy: 0.5 })).toBe(0);
    expect(scoreRun(getExercise('memory-order'), { accuracy: 1 })).toBe(100);
    expect(scoreRun(getExercise('memory-updating'), { accuracy: 2 / 3 })).toBe(67);
    expect(getExercise('memory-updating').levelPassed({ accuracy: 1 })).toBe(true);
    expect(getExercise('memory-updating').levelPassed({ accuracy: 2 / 3 })).toBe(false);
    expect(getExercise('eye-double').levelPassed({ accuracy: 0.75 })).toBe(true);
  });
});
