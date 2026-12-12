import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';
import {
  EYE_SPEEDS, MIN_STEP_MS, normalizeEyeSpeed, speedFactor, scaleMs, createSpeedLog, isAssisted,
} from '@/core/eyeSpeed.js';
import { createClock } from '@/core/useClock.js';
import { createScheduler, playTimeline } from '@/core/useScheduler.js';
import { exercises } from '@/exercises/registry.js';
import { categoryAverages } from '@/core/progressStats.js';
import { useProgressStore, EYE_DAILY_LIMIT_MIN } from '@/stores/progress.js';
import { DEFAULT_SETTINGS } from '@/stores/settings.js';

describe('eye speed factors', () => {
  it('has three steps, fast is capped well below the photosensitivity limit', () => {
    expect(EYE_SPEEDS).toEqual({ slow: 0.7, normal: 1, fast: 1.25 });
    // The fastest allowed change must stay under 3 per second.
    expect(1000 / MIN_STEP_MS).toBeLessThan(3);
  });
  it('falls back to normal and caps fast with reduced motion', () => {
    expect(normalizeEyeSpeed('warp')).toBe('normal');
    expect(speedFactor('fast')).toBe(1.25);
    expect(speedFactor('fast', true)).toBe(1);
    expect(speedFactor('slow', true)).toBe(0.7);
    expect(speedFactor(undefined)).toBe(1);
  });
  it('never shortens a step below the floor, but always allows slowing down', () => {
    expect(scaleMs(450, 1.25)).toBe(400);
    expect(scaleMs(1000, 1.25)).toBe(800);
    expect(scaleMs(300, 1.25)).toBe(300);
    expect(scaleMs(1000, 0.7)).toBeCloseTo(1428.6, 0);
  });
  it('is remembered as a setting', () => {
    expect(DEFAULT_SETTINGS.eyeSpeed).toBe('normal');
  });
});

describe('clock rate', () => {
  it('runs faster or slower from the moment of the change and keeps what it counted', () => {
    let t = 0;
    const c = createClock(() => t);
    t = 1000; c.setRate(2);
    t = 2000; expect(c.elapsed()).toBe(3000);
    c.setRate(0.5); t = 3000; expect(c.elapsed()).toBe(3500);
  });
  it('stays stopped while paused, even when the rate changes', () => {
    let t = 0;
    const c = createClock(() => t);
    t = 1000; c.pause(); c.setRate(2); t = 9000;
    expect(c.elapsed()).toBe(1000);
    c.resume(); t = 9500; expect(c.elapsed()).toBe(2000);
  });
});

describe('scheduler rate', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const mk = () => createScheduler({ now: () => performance.now() });

  it('scales new timers and a running timeline', () => {
    const s = mk(); const steps = [];
    s.setRate(2);
    playTimeline(s, [1000, 1000], (i) => steps.push(i), () => steps.push('done'));
    vi.advanceTimersByTime(499); expect(steps).toEqual([0]);
    vi.advanceTimersByTime(2); expect(steps).toEqual([0, 1]);
    vi.advanceTimersByTime(500); expect(steps).toEqual([0, 1, 'done']);
  });
  it('rescales what is pending when the speed changes mid-run', () => {
    const s = mk(); const fn = vi.fn();
    s.after(2000, fn);
    vi.advanceTimersByTime(1000);
    s.setRate(0.5); // the remaining second now takes two
    vi.advanceTimersByTime(1900); expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(200); expect(fn).toHaveBeenCalledTimes(1);
  });
  it('does not cut a step in progress below the 400 ms floor when speeding up', () => {
    const s = mk(); const fn = vi.fn();
    s.after(500, fn);
    s.setRate(1.25);
    vi.advanceTimersByTime(399); expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2); expect(fn).toHaveBeenCalled();
  });
  it('changing speed while paused does not fire anything and resumes at the new pace', () => {
    const s = mk(); const fn = vi.fn();
    s.after(1000, fn);
    vi.advanceTimersByTime(500);
    s.pause(); s.setRate(0.5); vi.advanceTimersByTime(5000);
    expect(fn).not.toHaveBeenCalled();
    s.resume();
    vi.advanceTimersByTime(900); expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(200); expect(fn).toHaveBeenCalled();
  });
});

describe('speed in the exercise catalogue', () => {
  const adjustable = exercises.filter((e) => e.speedAdjustable);
  it('only eye exercises with motion or timing offer it', () => {
    expect(adjustable.length).toBeGreaterThan(10);
    expect(adjustable.every((e) => e.category === 'eye')).toBe(true);
  });
  it('never on flashing exercises or static ones', () => {
    expect(adjustable.some((e) => e.flashing)).toBe(false);
    for (const id of ['eye-peripheral', 'eye-palming', 'eye-blinking', 'eye-schulte']) {
      expect(exercises.find((e) => e.id === id).speedAdjustable).toBeFalsy();
    }
  });
  it('fast keeps every timed step at or above the floor for every level', () => {
    for (const e of adjustable) {
      for (let l = e.minLevel; l <= e.maxLevel; l += 1) {
        const p = e.paramsForLevel(l);
        for (const k of ['intervalMs', 'jumpMs', 'showMs', 'rowMs', 'displayMs']) {
          if (p[k] != null) expect(scaleMs(p[k], EYE_SPEEDS.fast)).toBeGreaterThanOrEqual(Math.min(p[k], MIN_STEP_MS));
        }
      }
    }
  });
});

describe('scoring fairness', () => {
  it('logs the slowest and fastest speed of a run', () => {
    const log = createSpeedLog(1);
    expect(log.summary()).toEqual({ speedMin: 1, speedMax: 1, assisted: false });
    log.note(1.25); log.note(0.7);
    expect(log.summary()).toEqual({ speedMin: 0.7, speedMax: 1.25, assisted: true });
    log.reset(1.25);
    expect(log.summary()).toEqual({ speedMin: 1.25, speedMax: 1.25, assisted: false });
  });
  it('a run that started fast but was slowed is assisted, one that was only fast is not', () => {
    expect(isAssisted({ raw: { assisted: true } })).toBe(true);
    expect(isAssisted({ raw: { assisted: false } })).toBe(false);
    expect(isAssisted({ raw: {} })).toBe(false);
  });
  it('assisted runs do not count towards category averages', () => {
    const eye = exercises.find((e) => e.category === 'eye' && e.scored);
    const results = [
      { exerciseId: eye.id, progressScore: 40, timestamp: 1, raw: {} },
      { exerciseId: eye.id, progressScore: 100, timestamp: 2, raw: { assisted: true } },
    ];
    expect(categoryAverages(results, exercises).eye).toBe(40);
  });
});

describe('daily eye limit cannot be bypassed with speed', () => {
  beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); });
  it('counts the real time of a run, whatever the speed was', async () => {
    const store = useProgressStore();
    const eye = exercises.find((e) => e.id === 'eye-pursuit');
    const mk = (i, raw) => ({
      id: `r${i}`, exerciseId: eye.id, timestamp: Date.now(), level: 1, params: {}, raw, passed: true,
      progressScore: 50, contentId: null, repeated: false, durationMs: 5 * 60 * 1000, appVersion: 't',
    });
    await store.addResult(mk(1, { speedMin: 0.7, speedMax: 0.7, assisted: true }));
    await store.addResult(mk(2, { speedMin: 1.25, speedMax: 1.25, assisted: false }));
    expect(store.todayEyeMinutes).toBeGreaterThanOrEqual(EYE_DAILY_LIMIT_MIN);
    // Assisted runs still count as training time, only their score is set aside.
    expect(store.best(eye.id)).toBe(50);
  });
});
