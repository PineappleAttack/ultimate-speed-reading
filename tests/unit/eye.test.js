import { describe, it, expect } from 'vitest';
import {
  lissajous, lemniscate, triangle, breathing, saccadeJumps, countVowels, countAccuracy,
  attentionEvents, scoreAttention,
} from '@/engines/MovingTargetEngine.js';
import { buildFlashTrials, flashOffset, summariseFlash } from '@/engines/StreamEngine.js';
import { buildPyramid } from '@/engines/PyramidEngine.js';
import { createClock } from '@/core/useClock.js';
import { getExercise } from '@/exercises/registry.js';

describe('path functions', () => {
  it('lissajous follows x = A sin(wt), y = B sin(2wt + phi)', () => {
    const p = lissajous(0, { omega: 1 });
    expect(p.x).toBeCloseTo(0);
    expect(p.y).toBeCloseTo(0.7 * Math.sin(Math.PI / 2));
    const q = lissajous(Math.PI / 2 * 1000, { omega: 1 });
    expect(q.x).toBeCloseTo(0.9);
  });
  it('stays inside the unit box for any time', () => {
    for (let t = 0; t < 120000; t += 997) {
      for (const p of [lissajous(t, { omega: 1.1 }), lemniscate(t, { omega: 0.8 })]) {
        expect(Math.abs(p.x)).toBeLessThanOrEqual(1);
        expect(Math.abs(p.y)).toBeLessThanOrEqual(1);
      }
    }
  });
  it('triangle wave reverses without a jump', () => {
    expect(triangle(0, 30000)).toBe(0);
    expect(triangle(30000, 30000)).toBe(30000);
    expect(triangle(45000, 30000)).toBe(15000);
    expect(triangle(60000, 30000)).toBe(0);
    expect(triangle(-1000, 30000)).toBe(1000);
  });
  it('lemniscate retraces its path after the direction change', () => {
    const a = lemniscate(10000, { omega: 0.6 });
    const b = lemniscate(50000, { omega: 0.6 }); // mirrored in time around 30 s
    expect(b.x).toBeCloseTo(a.x, 6);
    expect(b.y).toBeCloseTo(a.y, 6);
    expect(lemniscate(0, { omega: 0.6 }).x).toBeCloseTo(0.9);
  });
  it('breathing scales between 20% and 150%', () => {
    expect(breathing(0).scale).toBeCloseTo(0.2);
    expect(breathing(4000).scale).toBeCloseTo(1.5);
    expect(breathing(8000).scale).toBeCloseTo(0.2);
  });
});

describe('saccade jumps', () => {
  it('alternates sides, is seeded and counts vowels', () => {
    const j = saccadeJumps(10, 5);
    expect(j.map((x) => Math.sign(x.x))).toEqual([-1, 1, -1, 1, -1, 1, -1, 1, -1, 1]);
    expect(saccadeJumps(10, 5)).toEqual(j);
    expect(countVowels([{ letter: 'A' }, { letter: 'B' }, { letter: 'E' }])).toBe(2);
  });
  it('scores counts by relative error', () => {
    expect(countAccuracy(10, 10)).toBe(1);
    expect(countAccuracy(10, 9)).toBeCloseTo(0.9);
    expect(countAccuracy(10, 30)).toBe(0);
    expect(countAccuracy(0, 0)).toBe(1);
    expect(countAccuracy(5, NaN)).toBe(0);
  });
});

describe('attention events', () => {
  it('are spread, seeded and have gaps', () => {
    const e = attentionEvents(9, 60000, 6);
    expect(e).toHaveLength(6);
    expect(attentionEvents(9, 60000, 6)).toEqual(e);
    expect(e[0]).toBeGreaterThanOrEqual(4000);
    expect(e[5] + 1500).toBeLessThanOrEqual(60000 - 4000 + 1);
    for (let i = 1; i < e.length; i++) expect(e[i] - e[i - 1]).toBeGreaterThanOrEqual(3000);
  });
  it('matches presses to events inside the window only', () => {
    const events = [5000, 20000];
    const s = scoreAttention(events, [5400, 5600, 12000, 21499], 1500);
    expect(s).toMatchObject({ hits: 2, total: 2, falsePresses: 2, hitRate: 1 });
    expect(scoreAttention(events, [21500]).hits).toBe(0);
    expect(scoreAttention([], []).hitRate).toBe(0);
  });
});

describe('peripheral flash', () => {
  const cfg = { trials: 16, distances: [0.2, 0.4] };
  it('builds balanced seeded trials', () => {
    const t = buildFlashTrials(3, cfg);
    expect(t).toHaveLength(16);
    expect(buildFlashTrials(3, cfg)).toEqual(t);
    expect(t.filter((x) => x.far)).toHaveLength(8);
    for (const x of t) {
      expect(x.choices).toHaveLength(4);
      expect(x.choices).toContain(x.letter);
      expect(new Set(x.choices).size).toBe(4);
    }
    for (const side of ['left', 'right', 'up', 'down']) expect(t.filter((x) => x.side === side)).toHaveLength(4);
  });
  it('computes offsets with a minimum and a screen limit', () => {
    const box = { width: 1000, height: 600 };
    expect(flashOffset({ side: 'left', distance: 0.3 }, box)).toEqual({ x: -300, y: 0 });
    expect(flashOffset({ side: 'down', distance: 0.01 }, box)).toEqual({ x: 0, y: 80 });
    expect(flashOffset({ side: 'right', distance: 0.9 }, box).x).toBe(476);
    expect(flashOffset({ side: 'up', distance: 0.5 }, box).y).toBe(-276);
  });
  it('summarises accuracy by distance', () => {
    const s = summariseFlash([{ correct: true, far: false }, { correct: false, far: true }, { correct: true, far: true }]);
    expect(s.accuracy).toBeCloseTo(2 / 3);
    expect(s.accuracyFar).toBe(0.5);
    expect(s.accuracyNear).toBe(1);
    expect(summariseFlash([]).accuracy).toBe(0);
  });
});

describe('word pyramid', () => {
  const pool = Array.from({ length: 40 }, (_, i) => `Wort${i}`);
  it('builds blocks with a valid question', () => {
    const b = buildPyramid(4, pool, { blocks: 6, rows: 5 });
    expect(b).toHaveLength(6);
    expect(buildPyramid(4, pool, { blocks: 6, rows: 5 })).toEqual(b);
    for (const x of b) {
      expect(x.rows).toHaveLength(5);
      expect(new Set(x.rows.flatMap((r) => [r.left, r.right])).size).toBe(10);
      expect(x.rows[x.askRow][x.askSide]).toBe(x.correct);
      expect(x.choices).toHaveLength(4);
      expect(new Set(x.choices).size).toBe(4);
    }
  });
});

describe('clock', () => {
  it('stops while paused', () => {
    let t = 0;
    const c = createClock(() => t);
    t = 1000; expect(c.elapsed()).toBe(1000);
    c.pause(); t = 5000; expect(c.elapsed()).toBe(1000); expect(c.paused).toBe(true);
    c.pause();
    c.resume(); c.resume(); t = 5500; expect(c.elapsed()).toBe(1500);
    c.restart(); expect(c.elapsed()).toBe(0);
  });
});

describe('eye exercise definitions', () => {
  it('map levels to parameters and criteria', () => {
    expect(getExercise('eye-saccade').paramsForLevel(3).intervalMs).toBe(800);
    expect(getExercise('eye-saccade').levelPassed({ accuracy: 0.8 })).toBe(true);
    expect(getExercise('eye-pursuit').paramsForLevel(2)).toMatchObject({ path: 'lissajous', omega: 0.8 });
    expect(getExercise('eye-eight').paramsForLevel(1)).toMatchObject({ path: 'lemniscate', flipEveryMs: 30000 });
    expect(getExercise('eye-eight').levelPassed({ hitRate: 0.5 })).toBe(false);
    const e5 = getExercise('eye-peripheral');
    expect(e5.flashing).toBe(true);
    expect(e5.paramsForLevel(3).distances).toEqual([0.35, 0.45]);
    expect(e5.rawValue({ accuracyFar: 0.6 })).toBe(0.6);
    expect(getExercise('eye-pyramid').content.pool).toBe('wordlists');
  });
});
