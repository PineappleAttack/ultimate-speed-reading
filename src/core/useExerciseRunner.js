import { ref, computed, onBeforeUnmount } from 'vue';
import { clamp } from './scoring.js';

/**
 * The single state machine for all exercises:
 * idle -> intro -> countdown -> running <-> paused -> evaluating -> result
 *                                 \-----> aborted
 */
export const STATES = ['idle', 'intro', 'countdown', 'running', 'paused', 'evaluating', 'result', 'aborted'];

const TRANSITIONS = {
  idle: ['intro'],
  intro: ['countdown', 'aborted'],
  countdown: ['running', 'aborted'],
  running: ['paused', 'evaluating', 'aborted'],
  paused: ['running', 'aborted'],
  evaluating: ['result', 'aborted'],
  result: ['intro', 'idle'],
  aborted: ['intro', 'idle'],
};

/**
 * @param {{ now?: () => number, doc?: Document }} [opts]
 */
export function useExerciseRunner(opts = {}) {
  const now = opts.now ?? (() => performance.now());
  const doc = opts.doc ?? (typeof document !== 'undefined' ? document : null);

  const state = ref('idle');
  const progress = ref(0);
  const elapsedMs = ref(0);
  const autoPaused = ref(false);
  let runStart = 0;
  let pauseStart = 0;
  let pausedTotal = 0;
  const listeners = { running: [], paused: [], stop: [] };

  function go(next) {
    if (!TRANSITIONS[state.value].includes(next)) {
      throw new Error(`Invalid transition ${state.value} -> ${next}`);
    }
    state.value = next;
  }

  const emit = (k) => listeners[k].forEach((fn) => fn());
  const on = (k, fn) => { listeners[k].push(fn); };

  function elapsed() {
    if (state.value === 'paused') return pauseStart - runStart - pausedTotal;
    if (state.value === 'running' || state.value === 'evaluating') return now() - runStart - pausedTotal;
    return elapsedMs.value;
  }

  const api = {
    state,
    progress,
    autoPaused,
    isActive: computed(() => state.value === 'running' || state.value === 'paused' || state.value === 'countdown'),
    on,
    elapsed,
    intro() { go('intro'); progress.value = 0; elapsedMs.value = 0; },
    startCountdown() { go('countdown'); },
    start() {
      go('running');
      runStart = now(); pausedTotal = 0; elapsedMs.value = 0;
      emit('running');
    },
    pause(auto = false) {
      if (state.value !== 'running') return;
      go('paused');
      pauseStart = now();
      autoPaused.value = auto;
      emit('paused');
    },
    resume() {
      if (state.value !== 'paused') return;
      pausedTotal += now() - pauseStart;
      autoPaused.value = false;
      go('running');
      emit('running');
    },
    evaluate() {
      if (state.value !== 'running') return;
      elapsedMs.value = elapsed();
      go('evaluating');
      emit('stop');
    },
    showResult() { go('result'); },
    abort() {
      if (!api.isActive.value && state.value !== 'intro' && state.value !== 'evaluating') return;
      elapsedMs.value = elapsed();
      go('aborted');
      emit('stop');
    },
    reset() { state.value = 'idle'; progress.value = 0; elapsedMs.value = 0; },
    setProgress(p) { progress.value = clamp(0, 1, p); },
    get elapsedMs() { return elapsedMs.value; },
  };

  function onVisibility() {
    if (doc?.hidden && state.value === 'running') api.pause(true);
  }
  if (doc) {
    doc.addEventListener('visibilitychange', onVisibility);
    try {
      onBeforeUnmount(() => doc.removeEventListener('visibilitychange', onVisibility));
    } catch { /* used outside a component */ }
  }
  api.dispose = () => doc?.removeEventListener('visibilitychange', onVisibility);
  return api;
}
