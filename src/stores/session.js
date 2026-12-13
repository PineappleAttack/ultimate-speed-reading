import { defineStore } from 'pinia';
import { reactive, computed, toRefs } from 'vue';
import { loadJson, saveJson, removeKey, SESSION_KEY } from '@/core/storage.js';
import { getPlan, buildSteps } from '@/data/plans.js';
import { exercises } from '@/exercises/registry.js';
import { dayKey } from '@/core/time.js';

const EMPTY = { active: false, planId: null, steps: [], index: 0, startedAt: null, day: null, resultIds: [] };

/** Current training session. Saved after every step so a reload or crash can resume. */
export const useSessionStore = defineStore('session', () => {
  const state = reactive(loadJson(SESSION_KEY, EMPTY));
  // A session from an earlier day is not resumed.
  if (state.active && state.day !== dayKey(Date.now())) Object.assign(state, structuredClone(EMPTY));

  const persist = () => saveJson(SESSION_KEY, { ...state, steps: [...state.steps], resultIds: [...state.resultIds] });

  const current = computed(() => (state.active ? state.steps[state.index] ?? null : null));
  const total = computed(() => state.steps.length);
  const finished = computed(() => state.active && state.index >= state.steps.length);
  const resumable = computed(() => state.active && !finished.value);

  function start(planId, { weeklyDue, allowFlashing }) {
    const plan = getPlan(planId);
    if (!plan) throw new Error(`Unknown plan ${planId}`);
    Object.assign(state, structuredClone(EMPTY), {
      active: true, planId, startedAt: Date.now(), day: dayKey(Date.now()),
      steps: buildSteps(plan, { weeklyDue, allowFlashing, exercises }),
    });
    persist();
  }

  /** Start a session from prepared steps, e.g. a day of the adaptive weekly plan. */
  function startSteps(planId, steps) {
    Object.assign(state, structuredClone(EMPTY), {
      active: true, planId, startedAt: Date.now(), day: dayKey(Date.now()), steps: steps.map((s) => ({ ...s })),
    });
    persist();
  }

  /** Called after a result was saved. Only advances when the exercise is the current step. */
  function completeCurrent(exerciseId, resultId) {
    if (!current.value || current.value.exerciseId !== exerciseId) return false;
    state.resultIds.push(resultId);
    state.index += 1;
    persist();
    return true;
  }

  function skip() {
    if (!current.value) return;
    state.index += 1;
    persist();
  }

  function clear() {
    Object.assign(state, structuredClone(EMPTY));
    removeKey(SESSION_KEY);
  }

  return { ...toRefs(state), state, current, total, finished, resumable, start, startSteps, completeCurrent, skip, clear };
});
