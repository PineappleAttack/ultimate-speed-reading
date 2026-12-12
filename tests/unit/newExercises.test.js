import { describe, it, expect } from 'vitest';
import {
  buildSearchField, countTargets, buildFixationStream, buildRingTrials, ringPosition, scoreSetRecall, meanScore, RING_POSITIONS,
} from '@/engines/ScanEngine.js';
import {
  makeEquation, buildOperationSets, scoreSerialRecall, buildAssociations, askOrder, scoreAssociations, buildPatterns,
} from '@/engines/WorkingMemoryEngine.js';
import { createRandom } from '@/core/useRandom.js';
import { exercises, getExercise, scoreRun } from '@/exercises/registry.js';

describe('search field (E9)', () => {
  it('has exactly the requested number of targets and is seeded', () => {
    for (const seed of [1, 2, 3, 99]) {
      const f = buildSearchField(seed, { rows: 6, cols: 8, targets: 7 });
      expect(f.cells).toHaveLength(6);
      expect(f.cells.every((r) => r.length === 8)).toBe(true);
      expect(f.count).toBe(7);
      expect(countTargets(f.cells, f.target)).toBe(7);
    }
    expect(buildSearchField(5, { rows: 4, cols: 4, targets: 3 })).toEqual(buildSearchField(5, { rows: 4, cols: 4, targets: 3 }));
  });
  it('never uses more targets than cells', () => {
    expect(buildSearchField(1, { rows: 1, cols: 2, targets: 9 }).count).toBe(2);
  });
});

describe('steady gaze stream (E10)', () => {
  it('counts the target digit, never repeats a digit twice in a row and is seeded', () => {
    for (const seed of [1, 7, 42]) {
      const s = buildFixationStream(seed, { items: 40 });
      expect(s.digits).toHaveLength(40);
      expect(s.count).toBe(s.digits.filter((d) => d === s.target).length);
      expect(s.digits.some((d, i) => i > 0 && d === s.digits[i - 1])).toBe(false);
      expect(s.digits.every((d) => d >= 1 && d <= 9)).toBe(true);
    }
    expect(buildFixationStream(3, { items: 20 })).toEqual(buildFixationStream(3, { items: 20 }));
  });
});

describe('ring span (E11)', () => {
  it('places 8 slots on a circle, the first at the top', () => {
    expect(RING_POSITIONS).toBe(8);
    const top = ringPosition(0);
    expect(top.x).toBeCloseTo(0);
    expect(top.y).toBeCloseTo(-1);
    expect(ringPosition(2).x).toBeCloseTo(1);
    for (let i = 0; i < 8; i++) expect(Math.hypot(ringPosition(i, 0.5).x, ringPosition(i, 0.5).y)).toBeCloseTo(0.5);
  });
  it('lights the requested number of distinct slots', () => {
    const t = buildRingTrials(4, { trials: 10, dots: 3 });
    expect(t).toHaveLength(10);
    for (const lit of t) {
      expect(new Set(lit).size).toBe(3);
      expect(lit.every((k) => k >= 0 && k < 8)).toBe(true);
    }
  });
  it('is chance-corrected: guessing everything scores zero', () => {
    expect(scoreSetRecall([1, 4], [1, 4]).score).toBe(1);
    expect(scoreSetRecall([1, 4], [1]).score).toBe(0.5);
    expect(scoreSetRecall([1, 4], [1, 4, 5]).score).toBe(0.5);
    expect(scoreSetRecall([1, 4], [0, 1, 2, 3, 4, 5, 6, 7]).score).toBe(0);
    expect(scoreSetRecall([1, 4], []).score).toBe(0);
    expect(meanScore([1, 0.5])).toBe(0.75);
    expect(meanScore([])).toBe(0);
  });
});

describe('operation span (M9)', () => {
  it('makes sums whose flag matches the shown result', () => {
    const r = createRandom(11);
    for (let i = 0; i < 100; i++) {
      const { text, correct } = makeEquation(r);
      const [expr, shown] = text.split(' = ');
      const value = Function(`return ${expr.replace('×', '*').replace('−', '-')}`)();
      expect(value === Number(shown)).toBe(correct);
    }
  });
  it('builds sets of the given sizes with distinct letters', () => {
    const sets = buildOperationSets(3, [2, 4, 6]);
    expect(sets.map((s) => s.items.length)).toEqual([2, 4, 6]);
    for (const s of sets) expect(new Set(s.items.map((x) => x.letter)).size).toBe(s.items.length);
  });
  it('scores serial recall by position and ignores case and spaces', () => {
    expect(scoreSerialRecall(['B', 'K', 'T'], 'b k t')).toEqual({ correct: 3, total: 3 });
    expect(scoreSerialRecall(['B', 'K', 'T'], 'BTK')).toEqual({ correct: 1, total: 3 });
    expect(scoreSerialRecall(['B', 'K', 'T'], '')).toEqual({ correct: 0, total: 3 });
  });
});

describe('names and numbers (M10)', () => {
  it('has unique names and unique two-digit numbers', () => {
    const p = buildAssociations(8, 6);
    expect(p).toHaveLength(6);
    expect(new Set(p.map((x) => x.name)).size).toBe(6);
    expect(new Set(p.map((x) => x.number)).size).toBe(6);
    expect(p.every((x) => x.number >= 11 && x.number <= 98)).toBe(true);
  });
  it('asks in a different order than studied', () => {
    for (const seed of [1, 2, 3, 4]) {
      const o = askOrder(seed, 5);
      expect([...o].sort()).toEqual([0, 1, 2, 3, 4]);
      expect(o).not.toEqual([0, 1, 2, 3, 4]);
    }
  });
  it('scores answers by name, typed as text or number', () => {
    const pairs = [{ name: 'Anna', number: 47 }, { name: 'Ben', number: 12 }, { name: 'Mia', number: 80 }];
    expect(scoreAssociations(pairs, { Anna: '47', Ben: 21, Mia: undefined })).toEqual({ correct: 1, total: 3 });
    expect(scoreAssociations(pairs, {})).toEqual({ correct: 0, total: 3 });
  });
});

describe('pattern grid (M11)', () => {
  it('fills the requested number of distinct cells inside the grid', () => {
    const rounds = buildPatterns(2, { rounds: 6, size: 4, cells: 5 });
    expect(rounds).toHaveLength(6);
    for (const r of rounds) {
      expect(new Set(r).size).toBe(5);
      expect(r.every((k) => k >= 0 && k < 16)).toBe(true);
    }
  });
});

describe('registry entries for the six new exercises', () => {
  const ids = ['eye-search', 'eye-steady', 'eye-ring', 'memory-opspan', 'memory-names', 'memory-pattern'];
  it('are scored, adaptive, not flashing and have valid level ranges', () => {
    for (const id of ids) {
      const e = getExercise(id);
      expect(e, id).toBeTruthy();
      expect(e).toMatchObject({ scored: true, adaptive: true, flashing: false, content: null });
      for (let l = e.minLevel; l <= e.maxLevel; l++) expect(() => e.paramsForLevel(l)).not.toThrow();
    }
    expect(exercises.filter((e) => e.category === 'eye')).toHaveLength(14);
    expect(exercises.filter((e) => e.category === 'memory')).toHaveLength(14);
  });
  it('score between 0 and 100 on the anchors', () => {
    expect(scoreRun(getExercise('eye-search'), { accuracy: 1 })).toBe(100);
    expect(scoreRun(getExercise('eye-search'), { accuracy: 0.5 })).toBe(0);
    expect(scoreRun(getExercise('eye-steady'), { accuracy: 0.75 })).toBe(50);
    expect(scoreRun(getExercise('eye-ring'), { accuracy: 0.6 })).toBe(60);
    expect(scoreRun(getExercise('memory-names'), { accuracy: 2 / 3 })).toBe(67);
    expect(scoreRun(getExercise('memory-pattern'), { accuracy: 1.5 })).toBe(100);
  });
  it('get harder with the level', () => {
    const s = (id, l) => getExercise(id).paramsForLevel(l);
    expect(s('eye-search', 3).rowMs).toBeLessThan(s('eye-search', 1).rowMs);
    expect(s('eye-steady', 3).intervalMs).toBeLessThan(s('eye-steady', 1).intervalMs);
    expect(s('eye-ring', 3).showMs).toBeLessThan(s('eye-ring', 1).showMs);
    expect(s('memory-names', 3).pairs).toBeGreaterThan(s('memory-names', 1).pairs);
    expect(s('memory-pattern', 3).cells).toBeGreaterThan(s('memory-pattern', 1).cells);
    expect(Math.max(...s('memory-opspan', 3).sizes)).toBeGreaterThan(Math.max(...s('memory-opspan', 1).sizes));
  });
  it('respect the health limits: no change faster than 3 per second', () => {
    for (let l = 1; l <= 3; l++) {
      expect(getExercise('eye-search').paramsForLevel(l).rowMs).toBeGreaterThanOrEqual(334);
      expect(getExercise('eye-steady').paramsForLevel(l).intervalMs).toBeGreaterThanOrEqual(900);
      expect(getExercise('eye-ring').paramsForLevel(l).showMs).toBeGreaterThanOrEqual(400);
    }
  });
  it('M9 needs both recall and sums, and guessing the sums lowers the score', () => {
    const m9 = getExercise('memory-opspan');
    expect(m9.levelPassed({ recallAccuracy: 0.9, mathAccuracy: 0.9 })).toBe(true);
    expect(m9.levelPassed({ recallAccuracy: 0.9, mathAccuracy: 0.6 })).toBe(false);
    expect(scoreRun(m9, { recallAccuracy: 1, mathAccuracy: 0.9 })).toBe(100);
    expect(scoreRun(m9, { recallAccuracy: 1, mathAccuracy: 0.5 })).toBe(50);
  });
});
