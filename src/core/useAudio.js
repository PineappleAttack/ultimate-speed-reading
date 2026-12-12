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
