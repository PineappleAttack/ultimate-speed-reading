/**
 * Training plans: warm-up (eyes), reading, memory, cool-down.
 * Steps use the exercise's current level, so plans adapt as the person improves.
 * @typedef {{ exerciseId:string, phase:'test'|'warmup'|'reading'|'memory'|'cooldown' }} PlanStep
 * @typedef {{ id:string, minutes:number, titleKey:string, descKey:string, steps:PlanStep[] }} Plan
 */

const w = (exerciseId) => ({ exerciseId, phase: 'warmup' });
const r = (exerciseId) => ({ exerciseId, phase: 'reading' });
const m = (exerciseId) => ({ exerciseId, phase: 'memory' });
const c = (exerciseId) => ({ exerciseId, phase: 'cooldown' });

/** @type {Plan[]} */
export const PLANS = [
  {
    id: 'beginner', minutes: 15, titleKey: 'plan.beginner', descKey: 'plan.beginnerDesc',
    steps: [w('eye-schulte'), w('eye-saccade'), r('reading-rsvp'), r('reading-chunks'), m('memory-digits'), m('memory-pairs'), c('eye-eight')],
  },
  {
    id: 'intermediate', minutes: 20, titleKey: 'plan.intermediate', descKey: 'plan.intermediateDesc',
    steps: [w('eye-schulte'), w('eye-saccade'), r('reading-rsvp'), r('reading-pacer'), r('reading-subvocal'), m('memory-words'), m('memory-nback'), m('memory-pairs'), c('eye-eight')],
  },
  {
    id: 'advanced', minutes: 30, titleKey: 'plan.advanced', descKey: 'plan.advancedDesc',
    steps: [w('eye-schulte'), w('eye-saccade'), w('eye-peripheral'), r('reading-rsvp'), r('reading-chunks'), r('reading-column'), r('reading-subvocal'), m('memory-words'), m('memory-nback'), m('memory-simon'), m('memory-corsi'), c('eye-eight')],
  },
];

export const getPlan = (id) => PLANS.find((p) => p.id === id);

/**
 * Steps of one session. The weekly reading test goes first when it is due.
 * Exercises with flashing stimuli are skipped without the photosensitivity opt-in.
 * @param {Plan} plan
 * @param {{ weeklyDue:boolean, allowFlashing:boolean, exercises:{ id:string, flashing:boolean }[] }} o
 * @returns {PlanStep[]}
 */
export function buildSteps(plan, { weeklyDue, allowFlashing, exercises }) {
  const flashing = new Set(exercises.filter((e) => e.flashing).map((e) => e.id));
  const steps = plan.steps.filter((s) => allowFlashing || !flashing.has(s.exerciseId));
  return weeklyDue ? [{ exerciseId: 'reading-normal', phase: 'test' }, ...steps] : steps;
}

/** Planned working time in seconds, from the exercises' estimates. */
export function plannedSeconds(steps, exercises) {
  const est = Object.fromEntries(exercises.map((e) => [e.id, e.estimatedSec]));
  return steps.reduce((s, x) => s + (est[x.exerciseId] ?? 0), 0);
}

/** Suggest a plan from the baseline Transfer WPM. A missing or failed baseline starts gently. */
export function suggestPlan(transferWpm) {
  if (!Number.isFinite(transferWpm) || transferWpm < 220) return 'beginner';
  if (transferWpm < 350) return 'intermediate';
  return 'advanced';
}
