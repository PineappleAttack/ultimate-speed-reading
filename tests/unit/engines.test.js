import { describe, it, expect } from 'vitest';
import { buildRsvpSchedule } from '@/engines/RsvpEngine.js';
import { planBeats } from '@/engines/BeatEngine.js';
import { createSchulte } from '@/engines/GridEngine.js';
import { createSpanSession, digits } from '@/engines/SpanEngine.js';
import { exercises, getExercise, scoreRun } from '@/exercises/registry.js';
import { validateContent } from '../../scripts/validate-content.mjs';

describe('RsvpEngine', () => {
  it('uses the base interval and adds pauses at punctuation', () => {
    const s = buildRsvpSchedule('Eins zwei, drei vier.', { wpm: 300 });
    expect(s.items.map((i) => i.text)).toEqual(['Eins', 'zwei,', 'drei', 'vier.']);
    expect(s.durations[0]).toBe(200);
    expect(s.durations[1]).toBeGreaterThan(200);
    expect(s.durations[3]).toBeGreaterThan(s.durations[1]);
    expect(s.totalMs).toBe(s.durations.reduce((a, b) => a + b, 0));
  });
  it('chunks several words per flash', () => {
    const s = buildRsvpSchedule('Ein Hund bellt laut im Garten.', { wpm: 300, chunkSize: 3 });
    expect(s.items.length).toBeLessThan(6);
    expect(s.durations[0]).toBeGreaterThanOrEqual(600);
  });
});

describe('GridEngine (Schulte)', () => {
  it('is deterministic and counts errors', () => {
    const a = createSchulte(4, 7); const b = createSchulte(4, 7);
    expect(a.cells).toEqual(b.cells);
    expect([...a.cells].sort((x, y) => x - y)).toEqual(Array.from({ length: 16 }, (_, i) => i + 1));
    expect(a.click(2)).toBe('wrong');
    expect(a.errors).toBe(1);
    for (let i = 1; i <= 16; i++) expect(a.click(i)).toBe('ok');
    expect(a.done).toBe(true);
    expect(a.click(1)).toBe('done');
  });
});

describe('SpanEngine', () => {
  it('raises the span after success and ends after two failures in a row', () => {
    const s = createSpanSession({ start: 3, seed: 1, symbols: digits });
    expect(s.sequence).toHaveLength(3);
    expect(s.submit([...s.sequence])).toBe(true);
    expect(s.span).toBe(4);
    expect(s.submit(['0'])).toBe(false);
    expect(s.over).toBe(false);
    expect(s.span).toBe(3);
    s.submit(['0']);
    expect(s.over).toBe(true);
    expect(s.best).toBe(3);
    expect(s.trials).toBe(3);
    expect(s.correctTrials).toBe(1);
  });
  it('supports backward recall and a maximum span', () => {
    const s = createSpanSession({ start: 3, seed: 2, symbols: digits, maxSpan: 3 });
    expect(s.submit([...s.sequence].reverse(), true)).toBe(true);
    expect(s.over).toBe(true);
  });
});

describe('registry', () => {
  it('defines one exercise per category plus R1 with valid anchors', () => {
    expect(exercises.map((e) => e.code)).toEqual(['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8', 'R9', 'E1', 'E2', 'E3', 'E4', 'E5', 'E6', 'E7', 'E8', 'E9', 'E10', 'E11', 'E12', 'E13', 'E14', 'E15', 'E16', 'E17', 'E18', 'E19', 'E20', 'E21', 'M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7', 'M8', 'M9', 'M10', 'M11', 'M12', 'M13', 'M14']);
    expect(getExercise('reading-normal').adaptive).toBe(false);
    for (const e of exercises) {
      expect(e.minLevel).toBeLessThanOrEqual(e.startLevel);
      expect(e.startLevel).toBeLessThanOrEqual(e.maxLevel);
      expect(e.anchors.zero).not.toBe(e.anchors.hundred);
    }
  });
  it('R1 passes at 6 of 8 questions', () => {
    const r1 = getExercise('reading-normal');
    expect(r1.levelPassed({ comprehension: 6 / 8, transferWpm: 300 })).toBe(true);
    expect(r1.levelPassed({ comprehension: 5 / 8, transferWpm: 300 })).toBe(false);
    expect(scoreRun(r1, { transferWpm: 375, comprehension: 0.75 })).toBe(50);
    expect(scoreRun(r1, { transferWpm: 375, comprehension: 0.5 })).toBe(0);
    expect(r1.levelPassed({ comprehension: 1, transferWpm: 9000 })).toBe(false);
  });
  it('R2 level criterion uses the rolling average and maps level to WPM', () => {
    const r2 = getExercise('reading-rsvp');
    expect(r2.paramsForLevel(4).wpm).toBe(250);
    expect(r2.levelPassed({ comprehension: 0.8, recent: [0.6, 0.8] })).toBe(true);
    expect(r2.levelPassed({ comprehension: 0.4, recent: [0.6, 0.6] })).toBe(false);
    expect(scoreRun(r2, { comprehension: 0.4, trainingWpm: 500 })).toBe(0);
    expect(scoreRun(r2, { comprehension: 0.8, trainingWpm: 475 })).toBe(50);
  });
  it('E1 normalises time by grid size and applies limits', () => {
    const e1 = getExercise('eye-schulte');
    expect(e1.paramsForLevel(3).gridSize).toBe(5);
    expect(e1.levelPassed({ errors: 1, timeMs: 50000 }, { gridSize: 5 })).toBe(true);
    expect(e1.levelPassed({ errors: 2, timeMs: 10000 }, { gridSize: 3 })).toBe(false);
    expect(e1.levelPassed({ errors: 0, timeMs: 60000 }, { gridSize: 5 })).toBe(false);
    expect(scoreRun(e1, { timeMs: 55000, gridSize: 5 })).toBe(50);
    expect(scoreRun(e1, { timeMs: 55000 * 9 / 25, gridSize: 3 })).toBe(50);
  });
  it('M1 scores the span and has a backward level', () => {
    const m1 = getExercise('memory-digits');
    expect(m1.paramsForLevel(2).backward).toBe(true);
    expect(m1.levelPassed({ maxSpan: 7 }, { backward: false })).toBe(true);
    expect(m1.levelPassed({ maxSpan: 5 }, { backward: true })).toBe(false);
    expect(scoreRun(m1, { maxSpan: 6.5 })).toBe(50);
  });
});

describe('reading variants', () => {
  it('R3 uses three-word chunks, R5 a column, R6 a metronome from 450 WPM', () => {
    expect(getExercise('reading-chunks').paramsForLevel(5)).toMatchObject({ wpm: 275, chunkSize: 3 });
    expect(getExercise('reading-column').paramsForLevel(5).column).toBe(true);
    expect(getExercise('reading-pacer').paramsForLevel(5).column).toBe(false);
    const r6 = getExercise('reading-subvocal');
    expect(r6.paramsForLevel(r6.startLevel)).toMatchObject({ wpm: 450, metronome: true });
    expect(r6.minLevel).toBe(12);
    expect(r6.paramsForLevel(r6.startLevel).countBeats).toBe(true);
  });
});

describe('reading variants R7 to R9', () => {
  it('R7 uses five-word chunks, R8 fades read lines, R9 marks two lines at once', () => {
    expect(getExercise('reading-wide').paramsForLevel(8)).toMatchObject({ chunkSize: 5 });
    expect(getExercise('reading-nolookback').paramsForLevel(5)).toMatchObject({ fade: true, column: false });
    expect(getExercise('reading-twolines').paramsForLevel(8)).toMatchObject({ lines: 2 });
  });
});

describe('content', () => {
  it('passes the validator', () => {
    const { errors, stats } = validateContent('public/content/de');
    expect(errors).toEqual([]);
    expect(stats.filter((s) => s.pool === 'baseline')).toHaveLength(12);
  });
});

describe('BeatEngine (R6 counting task)', () => {
  it('is deterministic and plans a countable number of accents', () => {
    const a = planBeats(60000, 500, 3);
    expect(planBeats(60000, 500, 3)).toEqual(a);
    expect(a.count).toBe(120);
    expect(a.accents).toHaveLength(120);
    expect(a.accents.filter(Boolean)).toHaveLength(a.accentCount);
    expect(a.accentCount).toBeGreaterThanOrEqual(3);
    expect(a.accentCount).toBeLessThanOrEqual(12);
  });
  it('never accents the first beat or two neighbours', () => {
    for (let seed = 0; seed < 30; seed++) {
      const { accents } = planBeats(30000, 500, seed);
      expect(accents[0]).toBe(false);
      accents.forEach((x, i) => { if (x) expect(accents[i + 1]).toBeFalsy(); });
    }
  });
  it('handles very short runs', () => {
    expect(planBeats(0, 500, 1)).toEqual({ count: 0, accents: [], accentCount: 0 });
    expect(planBeats(1000, 500, 1).accentCount).toBeLessThanOrEqual(2);
  });
});
