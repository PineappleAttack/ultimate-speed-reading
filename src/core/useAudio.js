import { clamp } from './scoring.js';

let ctx = null;
let master = 0.6;

/** Master volume 0..1, applied on top of each tone's own level. */
export function setMasterVolume(v) { master = clamp(0, 1, Number(v) || 0); }

/** Created only after a user gesture (autoplay policy). Returns null when unsupported. */
export function unlockAudio() {
  if (ctx) return ctx;
  const Ctor = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  if (!Ctor) return null;
  ctx = new Ctor();
  if (ctx.state === 'suspended') ctx.resume?.();
  return ctx;
}

/**
 * Play a short tone. Silent no-op without Web Audio.
 * @param {number} freq @param {number} ms @param {number} [volume]
 * @param {number} [when] audio-clock time offset in seconds
 */
export function beep(freq = 880, ms = 40, volume = 0.15, when = 0) {
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const t0 = ctx.currentTime + when;
  osc.frequency.value = freq;
  const level = Math.max(0.0002, volume * master / 0.6);
  gain.gain.setValueAtTime(level, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + ms / 1000);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + ms / 1000 + 0.02);
}

/**
 * Play a soft cue tone: a sine with a slow attack (no click) and a long fade, kept quiet on purpose.
 * Silent no-op without Web Audio or before the context was unlocked by a user gesture.
 * @param {number} freq @param {number} ms @param {number} [level] gain 0..1 before the master volume
 */
export function softTone(freq = 440, ms = 250, level = 0.08) {
  if (!ctx) return false;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const t0 = ctx.currentTime;
  const peak = Math.max(0.0002, Math.min(0.2, level * master / 0.6));
  osc.type = 'sine';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(peak, t0 + 0.04);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + ms / 1000);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + ms / 1000 + 0.02);
  return true;
}
