import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { zigZagStops, sumDigits, sumAccuracy, breathing } from '@/engines/MovingTargetEngine.js';
import { scoreSentence } from '@/engines/RecallEngine.js';
import { getExercise, scoreRun } from '@/exercises/registry.js';
import { validateContent } from '../../scripts/validate-content.mjs';

const CONTENT = join(process.cwd(), 'public', 'content', 'de');

describe('zig-zag path (E7)', () => {
  it('visits both ends of every line, top to bottom, on each pass', () => {
    const stops = zigZagStops(4, 3, 7);
    expect(stops).toHaveLength(4 * 2 * 3);
    expect(stops[0]).toMatchObject({ x: -0.85, line: 0 });
    expect(stops[1]).toMatchObject({ x: 0.85, line: 0 });
    expect(stops[2].y).toBeGreaterThan(stops[0].y);
    expect(stops[8]).toMatchObject({ x: -0.85, line: 0 }); // second pass restarts at the top
  });
  it('is deterministic for a seed and digits are 1 to 9', () => {
    expect(zigZagStops(5, 2, 3)).toEqual(zigZagStops(5, 2, 3));
    expect(zigZagStops(5, 2, 4).map((s) => s.digit)).not.toEqual(zigZagStops(5, 2, 3).map((s) => s.digit));
    expect(zigZagStops(6, 3, 1).every((s) => s.digit >= 1 && s.digit <= 9)).toBe(true);
  });
  it('sums digits and rates the answer', () => {
    const stops = zigZagStops(4, 3, 7);
    expect(sumDigits(stops)).toBe(stops.reduce((s, x) => s + x.digit, 0));
    expect(sumAccuracy(100, 100)).toBe(1);
    expect(sumAccuracy(100, 95)).toBeCloseTo(0.8);
    expect(sumAccuracy(100, 10)).toBe(0);
    expect(sumAccuracy(100, NaN)).toBe(0);
  });
});

describe('flash sentence scoring (M7)', () => {
  const s = 'Der Bus kommt heute zehn Minuten später.';
  it('scores word accuracy regardless of case and punctuation', () => {
    expect(scoreSentence(s, 'der bus kommt heute zehn minuten später').accuracy).toBe(1);
  });
  it('allows one typo in long words only', () => {
    expect(scoreSentence(s, 'Der Bus kommt heute zehn Minuten spater').hits).toBe(7); // 6+ letters: one typo is fine
    expect(scoreSentence(s, 'Der Bas kommt heute zehn Minuten später').hits).toBe(6); // "Bus" is short: no typo allowed
  });
  it('counts partial recall and extra words', () => {
    const r = scoreSentence(s, 'Der Bus kommt morgen');
    expect(r).toMatchObject({ hits: 3, total: 7, extra: 1 });
    expect(r.accuracy).toBeCloseTo(3 / 7);
  });
  it('does not match one target twice', () => {
    expect(scoreSentence('ja ja nein', 'ja ja ja').hits).toBe(2);
  });
});

describe('breathing (E8)', () => {
  it('moves between 20% and 150% in a 4 s / 4 s rhythm', () => {
    expect(breathing(0).scale).toBeCloseTo(0.2);
    expect(breathing(4000).scale).toBeCloseTo(1.5);
    expect(breathing(8000).scale).toBeCloseTo(0.2);
  });
});

describe('phase 9 registry entries', () => {
  it('E8 is a relaxation exercise: unscored and never adapted', () => {
    const e8 = getExercise('eye-focus');
    expect(e8).toMatchObject({ scored: false, adaptive: false, flashing: false });
    expect(scoreRun(e8, { breaths: 6 })).toBe(0);
  });
  it('E7 passes at 80% and scores on the attention anchors', () => {
    const e7 = getExercise('eye-zigzag');
    expect(e7.levelPassed({ accuracy: 0.8 })).toBe(true);
    expect(e7.levelPassed({ accuracy: 0.7 })).toBe(false);
    expect(scoreRun(e7, { accuracy: 1 })).toBe(100);
    expect(e7.paramsForLevel(3).intervalMs).toBeLessThan(e7.paramsForLevel(1).intervalMs);
  });
  it('M7 gets harder with shorter display times', () => {
    const m7 = getExercise('memory-sentence');
    const times = [1, 2, 3, 4].map((l) => m7.paramsForLevel(l).displayMs);
    expect(times).toEqual([...times].sort((a, b) => b - a));
    expect(times.at(-1)).toBeGreaterThanOrEqual(300);
    expect(m7.levelPassed({ accuracy: 0.85 })).toBe(true);
    expect(m7.levelPassed({ accuracy: 0.8 })).toBe(false);
    expect(m7.content.pool).toBe('sentences');
  });
  it('M8 uses stories, 5 detail questions and passes at 4 of 5', () => {
    const m8 = getExercise('memory-story');
    expect(m8.content).toEqual({ pool: 'stories', questions: 5 });
    expect(m8.levelPassed({ accuracy: 4 / 5 })).toBe(true);
    expect(m8.levelPassed({ accuracy: 3 / 5 })).toBe(false);
    expect(scoreRun(m8, { accuracy: 0.6 })).toBe(60);
  });
  it('should-priority exercises are marked as such', () => {
    expect(['eye-zigzag', 'eye-focus', 'memory-sentence', 'memory-story'].every((id) => getExercise(id).priority === 'should')).toBe(true);
  });
});

describe('phase 9 content', () => {
  it('passes the validator, including stories and 40 sentences', () => {
    const { errors } = validateContent(CONTENT);
    expect(errors).toEqual([]);
  });
  it('is listed in index.json', () => {
    const idx = JSON.parse(readFileSync(join(CONTENT, 'index.json'), 'utf8'));
    expect(idx.sentences).toBe('sentences.json');
    expect(idx.stories.length).toBeGreaterThanOrEqual(5);
  });
});
