import { describe, it, expect } from 'vitest';
import {
  makeCode, codeVariants, fillerLine, buildReturnTrials, buildJumpTargets, judgeTap, summarizeTargets,
} from '@/engines/SweepEngine.js';
import { createRandom } from '@/core/useRandom.js';
import { exercises, getExercise, scoreRun } from '@/exercises/registry.js';

describe('line return sprint (E20)', () => {
  it('makes consonant-vowel-consonant codes', () => {
    const r = createRandom(3);
    for (let i = 0; i < 50; i++) expect(makeCode(r)).toMatch(/^[BDFGHKLMNPRSTVZ][AEIOU][BDFGHKLMNPRSTVZ]$/);
  });
  it('makes distinct variants that differ in exactly one letter', () => {
    const r = createRandom(9);
    for (let n = 0; n < 30; n++) {
      const code = makeCode(r);
      const v = codeVariants(code, 3, r);
      expect(new Set(v).size).toBe(3);
      for (const x of v) {
        expect(x).not.toBe(code);
        expect([...x].filter((c, k) => c !== code[k])).toHaveLength(1);
      }
    }
  });
  it('builds filler lines of word lengths', () => {
    const line = fillerLine(createRandom(1), 5);
    expect(line).toHaveLength(5);
    expect(line.every((n) => n >= 2 && n <= 9)).toBe(true);
  });
  it('builds seeded trials with the code among four options, cycling through line pairs', () => {
    const a = buildReturnTrials(5, { trials: 12, lines: 6 });
    expect(a).toEqual(buildReturnTrials(5, { trials: 12, lines: 6 }));
    expect(a.page).toHaveLength(6);
    expect(a.trials).toHaveLength(12);
    a.trials.forEach((t, i) => {
      expect(t.options).toHaveLength(4);
      expect(t.options).toContain(t.code);
      expect(new Set(t.options).size).toBe(4);
      expect(t.line).toBe(i % 5);
      expect(t.line + 1).toBeLessThan(6);
      expect(t.waitMs).toBeGreaterThanOrEqual(700);
      expect(t.waitMs).toBeLessThanOrEqual(1300);
      if (i > 0) expect(t.code).not.toBe(a.trials[i - 1].code);
    });
  });
});

describe('jump targets (E21)', () => {
  it('keeps targets inside the margin and far enough from the last one', () => {
    for (const seed of [1, 2, 77]) {
      const t = buildJumpTargets(seed, { targets: 20 });
      expect(t).toHaveLength(20);
      for (const p of t) {
        expect(p.x).toBeGreaterThanOrEqual(0.08); expect(p.x).toBeLessThanOrEqual(0.92);
        expect(p.y).toBeGreaterThanOrEqual(0.08); expect(p.y).toBeLessThanOrEqual(0.92);
      }
      for (let i = 1; i < t.length; i++) expect(Math.hypot(t[i].x - t[i - 1].x, t[i].y - t[i - 1].y)).toBeGreaterThanOrEqual(0.35);
    }
    expect(buildJumpTargets(4, { targets: 5 })).toEqual(buildJumpTargets(4, { targets: 5 }));
  });
  it('gives up looking for a far jump when that is impossible', () => {
    expect(buildJumpTargets(1, { targets: 3, minJump: 5 })).toHaveLength(3);
  });
  it('judges taps by distance from the centre', () => {
    expect(judgeTap(0, 0, 20)).toEqual({ hit: true, precision: 1 });
    expect(judgeTap(6, 8, 20)).toEqual({ hit: true, precision: 0.5 });
    expect(judgeTap(20, 0, 20)).toEqual({ hit: true, precision: 0 });
    expect(judgeTap(21, 0, 20)).toEqual({ hit: false, precision: 0 });
    expect(judgeTap(0, 0, 0).hit).toBe(false);
  });
  it('summarizes hits, time and precision; timeouts are misses', () => {
    const s = summarizeTargets([
      { hit: true, precision: 1, ms: 400 },
      { hit: true, precision: 0.5, ms: 600 },
      { hit: false, precision: 0, ms: 300 },
      { hit: false },
    ], 4);
    expect(s).toEqual({ hits: 2, total: 4, accuracy: 0.5, meanMs: 500, precision: 0.75 });
    expect(summarizeTargets([], 0)).toEqual({ hits: 0, total: 0, accuracy: 0, meanMs: 0, precision: 0 });
    expect(summarizeTargets([{ hit: true }], 1)).toMatchObject({ meanMs: 0, precision: 0 });
  });
});

describe('registry entries for E20 and E21', () => {
  const ids = ['eye-return', 'eye-targets'];
  it('are scored, adaptive, not flashing and offer the speed regulator', () => {
    for (const id of ids) {
      const e = getExercise(id);
      expect(e).toMatchObject({
        category: 'eye', scored: true, adaptive: true, flashing: false, speedAdjustable: true, content: null, minLevel: 1, maxLevel: 3,
      });
    }
    expect(exercises).toHaveLength(44);
  });
  it('keep every display at or above 400 ms and get harder with the level', () => {
    const p = (id, l) => getExercise(id).paramsForLevel(l);
    for (let l = 1; l <= 3; l++) {
      expect(p('eye-return', l).showMs).toBeGreaterThanOrEqual(400);
      expect(p('eye-targets', l).limitMs).toBeGreaterThanOrEqual(1000);
    }
    expect(p('eye-return', 3).showMs).toBeLessThan(p('eye-return', 1).showMs);
    expect(p('eye-return', 3).widthPct).toBeGreaterThan(p('eye-return', 1).widthPct);
    expect(p('eye-targets', 3).sizePx).toBeLessThan(p('eye-targets', 1).sizePx);
    expect(p('eye-targets', 3).limitMs).toBeLessThan(p('eye-targets', 1).limitMs);
  });
  it('score on their anchors and pass at 80 %', () => {
    expect(scoreRun(getExercise('eye-return'), { accuracy: 0.25 })).toBe(0);
    expect(scoreRun(getExercise('eye-return'), { accuracy: 0.95 })).toBe(100);
    expect(scoreRun(getExercise('eye-targets'), { accuracy: 0.5 })).toBe(0);
    expect(scoreRun(getExercise('eye-targets'), { accuracy: 0.75 })).toBe(50);
    for (const id of ids) {
      expect(getExercise(id).levelPassed({ accuracy: 0.8 })).toBe(true);
      expect(getExercise(id).levelPassed({ accuracy: 0.75 })).toBe(false);
    }
  });
});
