import { CUES, cueChannels } from '@/engines/EyeCues.js';
import { softTone } from '@/core/useAudio.js';

/** True when the browser can vibrate (not iOS Safari, many desktops). */
export function canVibrate(nav = typeof navigator === 'undefined' ? null : navigator) {
  return typeof nav?.vibrate === 'function';
}

/**
 * Plays one cue on the channels the user turned on. Safe everywhere: unsupported channels are skipped.
 * @param {string} name key of CUES
 * @param {{sound:boolean, eyeCueSound:boolean, eyeCueHaptic:boolean}} settings
 * @param {{reducedMotion?:boolean, nav?:object, tone?:Function}} [env]
 * @returns {{sound:boolean, haptic:boolean}} what was actually used
 */
export function playCue(name, settings, env = {}) {
  const cue = CUES[name];
  const nav = env.nav ?? (typeof navigator === 'undefined' ? null : navigator);
  const ch = cueChannels(settings, { reducedMotion: env.reducedMotion, canVibrate: canVibrate(nav) });
  const used = { sound: false, haptic: false };
  if (!cue) return used;
  if (ch.sound) used.sound = !!(env.tone ?? softTone)(cue.freq, cue.ms, cue.level);
  if (ch.haptic) { try { used.haptic = !!nav.vibrate(cue.vib); } catch { /* ignore */ } }
  return used;
}
