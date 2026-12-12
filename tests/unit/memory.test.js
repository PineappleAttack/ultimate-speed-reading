import { describe, it, expect } from 'vitest';
import { probit, dPrime } from '@/core/stats.js';
import { buildNBack, scoreNBack } from '@/engines/StreamEngine.js';
import { pickWords, scoreRecall } from '@/engines/RecallEngine.js';
import { createMemory } from '@/engines/GridEngine.js';
import { createSpanSession } from '@/engines/SpanEngine.js';
import { getExercise, scoreRun } from '@/exercises/registry.js';

describe('stats', () => {
  it('probit matches known values', () => {
    expect(probit(0.5)).toBeCloseTo(0, 6);
    expect(probit(0.975)).toBeCloseTo(1.959964, 4);
    expect(probit(0.01)).toBeCloseTo(-2.326348, 4);
    expect(probit(0.99)).toBeCloseTo(2.326348, 4);
    expect(() => probit(0)).toThrow();
  });
  it('d-prime is zero for guessing, positive for skill, finite for perfect runs', () => {
    expect(dPrime({ hits: 5, misses: 5, falseAlarms: 5, correctRejections: 5 })).toBeCloseTo(0, 6);
    expect(dPrime({ hits: 9, misses: 1, falseAlarms: 2, correctRejections: 18 })).toBeGreaterThan(1.5);
    const perfect = dPrime({ hits: 10, misses: 0, falseAlarms: 0, correctRejections: 20 });
    expect(Number.isFinite(perfect)).toBe(true);
    expect(dPrime({ hits: 2, misses: 8, falseAlarms: 8, correctRejections: 12 })).toBeLessThan(0);
  });
});

describe('n-back', () => {
  it('builds sequences whose targets really match n back and avoid accidental matches', () => {
    for (const n of [1, 2, 3]) {
      const s = buildNBack(11, { n, trials: 60 });
      expect(s).toHaveLength(60);
      s.forEach((t, i) => {
        if (i < n) expect(t.target).toBe(false);
        else expect(t.letter === s[i - n].letter).toBe(t.target);
      });
      const rate = s.filter((t) => t.target).length / (60 - n);
      expect(rate).toBeGreaterThan(0.15);
      expect(rate).toBeLessThan(0.45);
    }
    expect(buildNBack(1, { n: 2, trials: 20 })).toEqual(buildNBack(1, { n: 2, trials: 20 }));
  });
  it('scores hits, misses, false alarms and rejections after the warm-up', () => {
    const seq = [{ target: false }, { target: false }, { target: true }, { target: false }, { target: true }, { target: false }];
    const resp = [true, true, true, true, false, false];
    expect(scoreNBack(seq, resp, 2)).toEqual({ hits: 1, misses: 1, falseAlarms: 1, correctRejections: 1 });
  });
});

describe('recall', () => {
  const targets = ['Tisch', 'Hund', 'Fenster', 'Regenschirm'];
  it('matches words once, allows one typo for 5+ letters and counts intrusions', () => {
    expect(scoreRecall(targets, 'tisch, Hund\nFenstr Auto')).toEqual({ recalled: 3, total: 4, intrusions: 1 });
    expect(scoreRecall(targets, 'Tisch Tisch')).toEqual({ recalled: 1, total: 4, intrusions: 1 });
    expect(scoreRecall(targets, 'Hun Hand')).toEqual({ recalled: 0, total: 4, intrusions: 2 });
    expect(scoreRecall(targets, '')).toEqual({ recalled: 0, total: 4, intrusions: 0 });
  });
  it('picks seeded unique words', () => {
    const pool = Array.from({ length: 30 }, (_, i) => `W${i}`);
    const w = pickWords(2, pool, 10);
    expect(new Set(w).size).toBe(10);
    expect(pickWords(2, pool, 10)).toEqual(w);
  });
});

describe('memory pairs', () => {
  it('plays a perfect game in one move per pair', () => {
    const g = createMemory(4, 4, 3);
    const byCard = {};
    g.cards.forEach((c, i) => { (byCard[c] ||= []).push(i); });
    for (const [a, b] of Object.values(byCard)) {
      expect(g.flip(a).type).toBe('first');
      expect(g.flip(b).type).toBe('match');
    }
    expect(g.done).toBe(true);
    expect(g.moves).toBe(g.optimum);
    expect(g.isMatched(0)).toBe(true);
  });
  it('handles misses, ignored flips and resolves', () => {
    const g = createMemory(4, 4, 3);
    const other = g.cards.findIndex((c, i) => i > 0 && c !== g.cards[0]);
    expect(g.flip(0).type).toBe('first');
    expect(g.flip(0).type).toBe('ignored');
    expect(g.first).toBe(0);
    expect(g.flip(other)).toMatchObject({ type: 'miss', pair: [0, other] });
    expect(g.pending).toEqual([0, other]);
    expect(g.flip(1).type).toBe('ignored');
    g.resolveMiss();
    expect(g.pending).toBeNull();
    expect(g.moves).toBe(1);
  });
  it('rejects unsupported boards and is deterministic', () => {
    expect(() => createMemory(3, 3, 1)).toThrow();
    expect(() => createMemory(8, 8, 1)).toThrow();
    expect(createMemory(6, 6, 5).cards).toEqual(createMemory(6, 6, 5).cards);
  });
});

describe('span without repeats', () => {
  it('never repeats the same block twice in a row', () => {
    const s = createSpanSession({ start: 9, seed: 4, symbols: () => '012345678', noRepeat: true });
    s.sequence.forEach((c, i) => { if (i) expect(c).not.toBe(s.sequence[i - 1]); });
  });
});

describe('memory exercise definitions', () => {
  it('map levels, criteria and scores', () => {
    const m2 = getExercise('memory-words');
    expect(m2.paramsForLevel(3).count).toBe(20);
    expect(m2.levelPassed({ recalled: 7, total: 10 })).toBe(true);
    expect(scoreRun(m2, { recalled: 9, total: 20 })).toBe(50);
    const m3 = getExercise('memory-pairs');
    expect(m3.paramsForLevel(3)).toEqual({ rows: 6, cols: 6 });
    expect(m3.levelPassed({ ratio: 2 }, { rows: 4, cols: 4 })).toBe(true);
    expect(m3.levelPassed({ ratio: 2.6 }, { rows: 4, cols: 5 })).toBe(false);
    expect(scoreRun(m3, { ratio: 2.1 })).toBe(50);
    const m4 = getExercise('memory-nback');
    expect(m4.paramsForLevel(2)).toMatchObject({ n: 2, stimulusMs: 2500 });
    expect(m4.levelPassed({ dPrime: 1.6, n: 2 })).toBe(true);
    expect(m4.levelPassed({ dPrime: 1.4, n: 2 })).toBe(false);
    expect(scoreRun(m4, { dPrime: 1.5 })).toBe(50);
    expect(getExercise('memory-simon').paramsForLevel(2).onMs).toBe(420);
    const m6 = getExercise('memory-corsi');
    expect(m6.paramsForLevel(2).backward).toBe(true);
    expect(m6.levelPassed({ maxSpan: 5, backward: true })).toBe(true);
    expect(m6.levelPassed({ maxSpan: 5, backward: false })).toBe(false);
    expect(scoreRun(m6, { maxSpan: 5.5 })).toBe(50);
  });
});
