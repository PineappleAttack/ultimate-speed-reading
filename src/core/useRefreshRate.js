/**
 * Measure the display refresh rate with requestAnimationFrame.
 * Falls back to 60 Hz when it cannot be measured.
 * @param {number} [frames]
 * @returns {Promise<number>}
 */
export function measureRefreshRate(frames = 30) {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame !== 'function') return resolve(60);
    const stamps = [];
    const tick = (t) => {
      stamps.push(t);
      if (stamps.length > frames) {
        const deltas = stamps.slice(1).map((s, i) => s - stamps[i]).sort((a, b) => a - b);
        const median = deltas[Math.floor(deltas.length / 2)];
        resolve(snapRate(1000 / median));
      } else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    setTimeout(() => resolve(60), 2000);
  });
}

/** Snap to a common refresh rate. @param {number} hz */
export function snapRate(hz) {
  if (!Number.isFinite(hz) || hz < 30) return 60;
  const common = [48, 50, 60, 72, 75, 90, 120, 144, 165, 240];
  return common.reduce((best, c) => (Math.abs(c - hz) < Math.abs(best - hz) ? c : best), 60);
}

/**
 * Round a display duration to whole frames.
 * @param {number} ms
 * @param {number} hz
 * @returns {{ frames:number, ms:number }}
 */
export function toFrames(ms, hz = 60) {
  const frames = Math.max(1, Math.round((ms / 1000) * hz));
  return { frames, ms: (frames / hz) * 1000 };
}

let cached = 60;
export const getRefreshRate = () => cached;
export async function initRefreshRate() {
  cached = await measureRefreshRate();
  return cached;
}
