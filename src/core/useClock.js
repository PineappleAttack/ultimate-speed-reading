/**
 * A clock that stops while paused. `elapsed()` returns ms since start without pause time.
 * `setRate` changes how fast it runs (1 = real time); time already counted is kept.
 * @param {() => number} [now]
 */
export function createClock(now = () => performance.now()) {
  let acc = 0; // clock time gathered before `last`
  let last = now();
  let rate = 1;
  let isPaused = false;
  const sync = () => { const t = now(); if (!isPaused) acc += (t - last) * rate; last = t; };
  return {
    elapsed() {
      return isPaused ? acc : acc + (now() - last) * rate;
    },
    pause() {
      if (isPaused) return;
      sync();
      isPaused = true;
    },
    resume() {
      if (!isPaused) return;
      last = now();
      isPaused = false;
    },
    setRate(r) { sync(); rate = r; },
    restart() { acc = 0; last = now(); isPaused = false; },
    get rate() { return rate; },
    get paused() { return isPaused; },
  };
}
