/**
 * Pure timing logic for the optional sound and vibration cues of the eye comfort breaks (E15 to E19).
 * Cues only repeat what the screen already shows (nothing is conveyed by sound alone), they are
 * soft and sparse (never more often than every ~1.5 s) and they follow the same scaled clock as
 * the visuals, so the speed control moves them along.
 */

/** Length of the soft blink phase, see blinkPhase() in RelaxEngine.js. */
const BLINK_MS = 1400;

/**
 * Cue definitions. `freq` in Hz and `ms` for the soft sine tone, `level` is a gentle 0..1 gain
 * before the master volume, `vib` the vibration pattern in ms (short pulses, no rhythmic buzzing).
 */
export const CUES = Object.freeze({
  start: { freq: 392, ms: 420, level: 0.1, vib: [30] },
  end: { freq: 294, ms: 650, level: 0.1, vib: [50] },
  turnRight: { freq: 523, ms: 220, level: 0.08, vib: [18] },
  turnLeft: { freq: 440, ms: 220, level: 0.08, vib: [18] },
  shift: { freq: 466, ms: 220, level: 0.08, vib: [18] },
  blink: { freq: 392, ms: 300, level: 0.09, vib: [25] },
  near: { freq: 494, ms: 300, level: 0.08, vib: [20] },
  far: { freq: 349, ms: 300, level: 0.08, vib: [20] },
});
export const CUE_NAMES = Object.freeze(Object.keys(CUES));

/** Times (ms) of one repeating series inside (from, to], starting at `offset` and repeating every `step`. */
function series(offset, step, from, to, name) {
  const out = [];
  if (!(step > 0)) return out;
  let k = Math.max(0, Math.ceil((from - offset) / step));
  for (; offset + k * step <= to; k++) {
    const at = offset + k * step;
    if (at > from) out.push({ at, k, name: typeof name === 'function' ? name(k) : name });
  }
  return out;
}

/**
 * Cues that fall in the time window (fromMs, toMs]. Use fromMs = -1 on the first frame to catch t = 0.
 * @param {string} mode palming | swinging | shifting | blinking | nearfar
 * @param {{durationMs:number, periodMs?:number, holdMs?:number, cycleMs?:number}} params
 * @param {number} slow pace multiplier for the cycle lengths (1, or 1.5 with reduced motion)
 * @param {number} fromMs @param {number} toMs
 * @returns {string[]} cue names in time order
 */
export function cuesBetween(mode, params, slow, fromMs, toMs) {
  const to = Math.min(toMs, params.durationMs);
  let ev = [];
  if (mode === 'palming') {
    if (fromMs < 0 && to >= 0) ev.push({ at: 0, name: 'start' });
    if (fromMs < params.durationMs && toMs >= params.durationMs) ev.push({ at: params.durationMs, name: 'end' });
  } else if (mode === 'swinging') {
    const p = params.periodMs * slow;
    ev = series(p / 4, p / 2, fromMs, to, (k) => (k % 2 === 0 ? 'turnRight' : 'turnLeft'));
  } else if (mode === 'shifting') {
    ev = series(params.holdMs * slow, params.holdMs * slow, fromMs, to, 'shift');
  } else if (mode === 'blinking') {
    const c = params.cycleMs * slow;
    ev = series(c - BLINK_MS, c, fromMs, to, 'blink');
  } else if (mode === 'nearfar') {
    const h = params.holdMs * slow;
    ev = series(0, h, fromMs, to, (k) => (k % 2 === 0 ? 'near' : 'far'));
  }
  return ev.sort((a, b) => a.at - b.at).map((e) => e.name);
}

/**
 * Only the newest cue of a batch is played. After a throttled tab or a pause nothing piles up.
 * @param {string[]} names
 */
export function lastCue(names) { return names.length ? names[names.length - 1] : null; }

/**
 * Which channels may be used. Sound needs the global switch (settings.sound) and the cue switch.
 * Vibration needs the cue switch, device support and no reduced-motion preference.
 * @param {{sound:boolean, eyeCueSound:boolean, eyeCueHaptic:boolean}} s
 * @param {{reducedMotion?:boolean, canVibrate?:boolean}} [env]
 */
export function cueChannels(s, env = {}) {
  return {
    sound: !!(s.sound && s.eyeCueSound),
    haptic: !!(s.eyeCueHaptic && env.canVibrate && !env.reducedMotion),
  };
}
