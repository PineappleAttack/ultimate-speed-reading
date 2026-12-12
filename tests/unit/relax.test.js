import { describe, it, expect } from 'vitest';
import { swingX, shiftIndex, SHIFT_POINTS, blinkPhase, nearFar, secondsLeft, edgeFade, RELAX_MODES } from '@/engines/RelaxEngine.js';
import { getExercise, scoreRun } from '@/exercises/registry.js';
import de from '@/i18n/de.json';
import en from '@/i18n/en.json';

describe('relaxation engine', () => {
  it('swings smoothly between -1 and 1', () => {
    expect(swingX(0)).toBeCloseTo(0);
    expect(swingX(1500, 6000)).toBeCloseTo(1);
    expect(swingX(4500, 6000)).toBeCloseTo(-1);
  });
  it('shifts at most once every few seconds', () => {
    expect(shiftIndex(0, 4000)).toBe(0);
    expect(shiftIndex(3999, 4000)).toBe(0);
    expect(shiftIndex(4000, 4000)).toBe(1);
    expect(shiftIndex(16000, 4000, SHIFT_POINTS.length)).toBe(0);
  });
  it('blinks slowly: rest first, lid closes and opens within 1.4 s', () => {
    expect(blinkPhase(0).cue).toBe('rest');
    expect(blinkPhase(3600 + 700, 5000).closed).toBeCloseTo(1);
    expect(blinkPhase(5000 - 1, 5000).closed).toBeLessThan(0.01);
  });
  it('alternates near and far', () => {
    expect(nearFar(0).target).toBe('near');
    expect(nearFar(8000).target).toBe('far');
    expect(nearFar(16000)).toEqual({ target: 'near', round: 1 });
  });
  it('counts down and fades the dark screen in and out', () => {
    expect(secondsLeft(0, 60000)).toBe(60);
    expect(secondsLeft(59001, 60000)).toBe(1);
    expect(secondsLeft(70000, 60000)).toBe(0);
    expect(edgeFade(0, 60000)).toBe(0);
    expect(edgeFade(30000, 60000)).toBe(1);
    expect(edgeFade(60000, 60000)).toBe(0);
  });
});

describe('relaxation exercises in the registry', () => {
  const ids = ['eye-palming', 'eye-swinging', 'eye-shifting', 'eye-blinking', 'eye-nearfar'];
  it('are unscored, never adapted, never flashing and count as eye exercises', () => {
    for (const id of ids) {
      const e = getExercise(id);
      expect(e).toMatchObject({ category: 'eye', scored: false, adaptive: false, flashing: false });
      expect(scoreRun(e, { durationMs: 1 })).toBe(0);
      expect(RELAX_MODES).toContain(e.paramsForLevel(1).mode);
      expect(e.estimatedSec).toBeLessThanOrEqual(70);
    }
  });
  it('frame them as relaxation and state that they do not improve eyesight', () => {
    for (const c of ['e15', 'e16', 'e17', 'e18', 'e19']) {
      expect(en.ex[c].instructions).toMatch(/relaxation break[^.]*\. It does not improve eyesight/);
      expect(de.ex[c].instructions).toMatch(/Entspannungspause[^.]*\. Sie verbessert die Sehschärfe nicht/);
    }
  });
});
