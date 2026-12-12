import { scaleMs } from './eyeSpeed.js';

/**
 * Scheduler that plans events at absolute target times (start + n * interval),
 * never by chaining setTimeout calls, so errors do not add up.
 * It can pause and resume and measures jitter.
 *
 * @param {{ now?: () => number, setTimer?: typeof setTimeout, clearTimer?: typeof clearTimeout }} [env]
 */
export function createScheduler(env = {}) {
  const now = env.now ?? (() => performance.now());
  const setTimer = env.setTimer ?? ((...a) => setTimeout(...a));
  const clearTimer = env.clearTimer ?? ((id) => clearTimeout(id));

  /** @type {{ at:number, fn:()=>void, id:any }[]} */
  let pending = [];
  let paused = false;
  let pausedAt = 0;
  let maxJitter = 0;
  let sumJitter = 0;
  let fired = 0;
  let rate = 1;

  function arm(item) {
    item.id = setTimer(() => {
      const jitter = Math.abs(now() - item.at);
      maxJitter = Math.max(maxJitter, jitter);
      sumJitter += jitter;
      fired += 1;
      pending = pending.filter((p) => p !== item);
      item.fn();
    }, Math.max(0, item.at - now()));
  }

  return {
    /** Run `fn` at the absolute time `at` (same clock as now()). */
    at(at, fn) {
      const item = { at, fn, id: null };
      pending.push(item);
      if (!paused) arm(item);
      return () => {
        clearTimer(item.id);
        pending = pending.filter((p) => p !== item);
      };
    },
    /** Run `fn` after `ms` of exercise time, i.e. `ms / rate` real time. */
    after(ms, fn) {
      return this.at(now() + scaleMs(ms, rate), fn);
    },
    /**
     * Change the speed (1 = as planned). What is still pending is rescaled from now on;
     * a step already under way is never cut shorter than the 400 ms floor.
     */
    setRate(r) {
      if (r === rate) return;
      const ratio = r / rate;
      const ref = paused ? pausedAt : now();
      pending.forEach((p) => {
        if (!paused) clearTimer(p.id);
        p.at = ref + scaleMs(Math.max(0, p.at - ref), ratio);
        if (!paused) arm(p);
      });
      rate = r;
    },
    get rate() { return rate; },
    pause() {
      if (paused) return;
      paused = true;
      pausedAt = now();
      pending.forEach((p) => clearTimer(p.id));
    },
    resume() {
      if (!paused) return;
      const shift = now() - pausedAt;
      paused = false;
      pending.forEach((p) => { p.at += shift; arm(p); });
    },
    clear() {
      pending.forEach((p) => clearTimer(p.id));
      pending = [];
    },
    get paused() { return paused; },
    get pendingCount() { return pending.length; },
    stats() {
      return { maxJitterMs: maxJitter, meanJitterMs: fired ? sumJitter / fired : 0, events: fired };
    },
    now,
  };
}

/**
 * Plays a sequence of events with variable durations on one absolute timeline.
 * `durations[i]` is how long item i stays. onStep(i) fires at the start of item i;
 * onDone fires at the end. Pausing shifts the whole timeline.
 * @param {ReturnType<typeof createScheduler>} sched
 * @param {number[]} durations
 * @param {(i:number)=>void} onStep
 * @param {()=>void} onDone
 */
export function playTimeline(sched, durations, onStep, onDone) {
  let t = sched.now();
  const cancels = [];
  durations.forEach((d, i) => {
    cancels.push(sched.at(t, () => onStep(i)));
    t += scaleMs(d, sched.rate);
  });
  cancels.push(sched.at(t, onDone));
  return () => cancels.forEach((c) => c());
}
