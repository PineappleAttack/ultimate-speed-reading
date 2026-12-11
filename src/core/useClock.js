/**
 * A clock that stops while paused. `elapsed()` returns ms since start without pause time.
 * @param {() => number} [now]
 */
export function createClock(now = () => performance.now()) {
  let start = now();
  let pausedAt = null;
  let pausedTotal = 0;
  return {
    elapsed() {
      return (pausedAt ?? now()) - start - pausedTotal;
    },
    pause() {
      if (pausedAt === null) pausedAt = now();
    },
    resume() {
      if (pausedAt !== null) { pausedTotal += now() - pausedAt; pausedAt = null; }
    },
    restart() { start = now(); pausedAt = null; pausedTotal = 0; },
    get paused() { return pausedAt !== null; },
  };
}
