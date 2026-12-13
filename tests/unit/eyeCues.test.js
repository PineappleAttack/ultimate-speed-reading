import { describe, it, expect, vi } from 'vitest';
import { cuesBetween, lastCue, cueChannels, CUES, CUE_NAMES } from '@/engines/EyeCues.js';
import { playCue, canVibrate } from '@/core/eyeCues.js';
import { softTone, unlockAudio } from '@/core/useAudio.js';
import { DEFAULT_SETTINGS } from '@/stores/settings.js';
import { RELAX_MODES } from '@/engines/RelaxEngine.js';
import { getExercise } from '@/exercises/registry.js';

const P = { durationMs: 60000, periodMs: 6000, holdMs: 4000, cycleMs: 5000 };

describe('eye cue timeline', () => {
  it('is off by default', () => {
    expect(DEFAULT_SETTINGS.eyeCueSound).toBe(false);
    expect(DEFAULT_SETTINGS.eyeCueHaptic).toBe(false);
  });
  it('palming: start at 0, end at the duration, nothing in between', () => {
    expect(cuesBetween('palming', P, 1, -1, 16)).toEqual(['start']);
    expect(cuesBetween('palming', P, 1, 16, 59000)).toEqual([]);
    expect(cuesBetween('palming', P, 1, 59000, 60000)).toEqual(['end']);
    expect(cuesBetween('palming', P, 1, 0, 16)).toEqual([]);
  });
  it('swinging: one cue per turn, alternating sides, following the speed-scaled period', () => {
    expect(cuesBetween('swinging', P, 1, -1, 6000)).toEqual(['turnRight', 'turnLeft']);
    expect(cuesBetween('swinging', P, 1, 1500, 4500)).toEqual(['turnLeft']);
    expect(cuesBetween('swinging', P, 1.5, -1, 2250)).toEqual(['turnRight']);
  });
  it('shifting, blinking and near/far fire once per step', () => {
    expect(cuesBetween('shifting', P, 1, -1, 12000)).toEqual(['shift', 'shift', 'shift']);
    expect(cuesBetween('blinking', P, 1, -1, 10000)).toEqual(['blink', 'blink']);
    expect(cuesBetween('blinking', P, 1, -1, 3599)).toEqual([]);
    expect(cuesBetween('nearfar', { ...P, holdMs: 8000 }, 1, -1, 16000)).toEqual(['near', 'far', 'near']);
  });
  it('never fires after the end and ignores unknown modes and bad steps', () => {
    expect(cuesBetween('swinging', P, 1, 59000, 90000)).toEqual([]);
    expect(cuesBetween('other', P, 1, -1, 5000)).toEqual([]);
    expect(cuesBetween('shifting', { ...P, holdMs: 0 }, 1, -1, 5000)).toEqual([]);
  });
  it('is never denser than one cue per 1.4 s of real time, even at the fastest speed', () => {
    const f = 1.25;
    const ids = ['eye-palming', 'eye-swinging', 'eye-shifting', 'eye-blinking', 'eye-nearfar'];
    RELAX_MODES.forEach((mode, i) => {
      const params = getExercise(ids[i]).paramsForLevel(1);
      for (const slow of [1, 1.5]) {
        const times = [];
        let prev = -1;
        for (let real = 0; real <= params.durationMs / f; real += 20) {
          const t = real * f;
          if (cuesBetween(mode, params, slow, prev, t).length) times.push(real);
          prev = t;
        }
        for (let k = 1; k < times.length; k++) expect(times[k] - times[k - 1]).toBeGreaterThanOrEqual(1400);
      }
    });
  });
  it('plays only the newest cue of a batch', () => {
    expect(lastCue(['a', 'b'])).toBe('b');
    expect(lastCue([])).toBeNull();
  });
  it('keeps every cue soft and short', () => {
    for (const n of CUE_NAMES) {
      const c = CUES[n];
      expect(c.level).toBeLessThanOrEqual(0.1);
      expect(c.freq).toBeGreaterThanOrEqual(250);
      expect(c.freq).toBeLessThanOrEqual(600);
      expect(c.vib.length).toBe(1);
      expect(c.vib[0]).toBeLessThanOrEqual(60);
    }
  });
});

describe('cue channels', () => {
  const on = { sound: true, eyeCueSound: true, eyeCueHaptic: true };
  it('needs the cue switch and the global sound switch', () => {
    expect(cueChannels(on, { canVibrate: true }).sound).toBe(true);
    expect(cueChannels({ ...on, sound: false }, { canVibrate: true }).sound).toBe(false);
    expect(cueChannels({ ...on, eyeCueSound: false }).sound).toBe(false);
  });
  it('vibrates only when supported and motion is not reduced', () => {
    expect(cueChannels(on, { canVibrate: true }).haptic).toBe(true);
    expect(cueChannels(on, { canVibrate: false }).haptic).toBe(false);
    expect(cueChannels(on, { canVibrate: true, reducedMotion: true }).haptic).toBe(false);
    expect(cueChannels({ ...on, eyeCueHaptic: false }, { canVibrate: true }).haptic).toBe(false);
  });
});

describe('playCue', () => {
  const on = { sound: true, eyeCueSound: true, eyeCueHaptic: true };
  it('plays tone and vibration when both are on', () => {
    const tone = vi.fn(() => true);
    const nav = { vibrate: vi.fn(() => true) };
    expect(playCue('blink', on, { nav, tone })).toEqual({ sound: true, haptic: true });
    expect(tone).toHaveBeenCalledWith(CUES.blink.freq, CUES.blink.ms, CUES.blink.level);
    expect(nav.vibrate).toHaveBeenCalledWith(CUES.blink.vib);
  });
  it('stays silent by default, when muted, with reduced motion, and for unknown cues', () => {
    const tone = vi.fn(() => true);
    const nav = { vibrate: vi.fn() };
    expect(playCue('blink', { sound: true, eyeCueSound: false, eyeCueHaptic: false }, { nav, tone })).toEqual({ sound: false, haptic: false });
    expect(playCue('blink', { ...on, sound: false }, { nav, tone, reducedMotion: true })).toEqual({ sound: false, haptic: false });
    expect(playCue('nope', on, { nav, tone })).toEqual({ sound: false, haptic: false });
    expect(tone).not.toHaveBeenCalled();
    expect(nav.vibrate).not.toHaveBeenCalled();
  });
  it('survives a browser without vibrate or a throwing vibrate', () => {
    expect(canVibrate({})).toBe(false);
    expect(canVibrate(null)).toBe(false);
    expect(playCue('end', on, { nav: {}, tone: () => false })).toEqual({ sound: false, haptic: false });
    expect(playCue('end', on, { nav: { vibrate: () => { throw new Error('x'); } }, tone: () => true })).toEqual({ sound: true, haptic: false });
  });
});

describe('softTone', () => {
  it('is silent before the audio context was unlocked by a gesture', () => {
    expect(softTone(440, 100)).toBe(false);
  });
  it('fades in slowly and out again at a low level', () => {
    const gain = { gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, connect: vi.fn(() => ({})) };
    const osc = { frequency: {}, connect: vi.fn(() => gain), start: vi.fn(), stop: vi.fn() };
    class Ctx {
      constructor() { this.currentTime = 1; this.state = 'running'; this.destination = {}; }
      createOscillator() { return osc; }
      createGain() { return gain; }
    }
    window.AudioContext = Ctx;
    unlockAudio();
    expect(softTone(440, 200, 5)).toBe(true);
    delete window.AudioContext;
    expect(osc.type).toBe('sine');
    const peak = gain.gain.linearRampToValueAtTime.mock.calls[0][0];
    expect(peak).toBeLessThanOrEqual(0.2);
    expect(gain.gain.linearRampToValueAtTime.mock.calls[0][1]).toBeGreaterThan(1.03);
  });
});
