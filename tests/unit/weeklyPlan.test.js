import { describe, it, expect } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';
import { buildWeeklyPlan, focusSequence, rankCategories, strugglingExercises, neglectedCategories, splitBudget, COMFORT_EYE, WEEK_DAYS } from '@/core/weeklyPlan.js';
import { DAY_MS } from '@/core/time.js';
import { exercises } from '@/exercises/registry.js';
import { getPlan } from '@/data/plans.js';
import { useSessionStore } from '@/stores/session.js';

const now = Date.UTC(2026, 11, 14, 10);
const run = (exerciseId, daysAgo, progressScore = 50, passed = true) => ({ exerciseId, timestamp: now - daysAgo * DAY_MS, progressScore, passed });
const base = { exercises, baseSteps: getPlan('beginner').steps, dailyGoalMin: 15, eyeLimitMin: 10, allowFlashing: false, weeklyDue: false, now };
const plan = (o = {}) => buildWeeklyPlan({ results: [], ...base, ...o });
const catOf = (id) => exercises.find((e) => e.id === id).category;
const mins = (day, cat) => day.steps.filter((s) => catOf(s.exerciseId) === cat).reduce((s, x) => s + exercises.find((e) => e.id === x.exerciseId).estimatedSec, 0) / 60;

describe('rankCategories', () => {
  it('is null without scored runs and puts the weakest first', () => {
    expect(rankCategories([], exercises)).toBeNull();
    const r = [run('reading-rsvp', 1, 80), run('memory-digits', 1, 20), run('eye-schulte', 1, 50)];
    expect(rankCategories(r, exercises)).toEqual(['memory', 'eye', 'reading']);
  });
  it('treats an untrained area as the weakest', () => {
    expect(rankCategories([run('reading-rsvp', 1, 80)], exercises)[0]).toBe('memory');
  });
});

describe('strugglingExercises and neglectedCategories', () => {
  it('flags exercises that failed twice in the last three runs', () => {
    const r = [run('reading-rsvp', 3, 10, true), run('reading-rsvp', 2, 10, false), run('reading-rsvp', 1, 10, false), run('memory-digits', 1, 10, false)];
    expect(strugglingExercises(r, exercises)).toEqual(['reading-rsvp']);
  });
  it('ignores the reading test and assisted runs', () => {
    const r = [run('reading-normal', 2, 1, false), run('reading-normal', 1, 1, false)];
    expect(strugglingExercises(r, exercises)).toEqual([]);
    const a = [{ ...run('reading-rsvp', 2, 1, false), raw: { assisted: true } }, { ...run('reading-rsvp', 1, 1, false), raw: { assisted: true } }];
    expect(strugglingExercises(a, exercises)).toEqual([]);
  });
  it('finds areas not practised for 14 days, but not for a new user', () => {
    expect(neglectedCategories([], exercises, now)).toEqual([]);
    expect(neglectedCategories([run('reading-rsvp', 1), run('memory-digits', 20)], exercises, now)).toEqual(['memory', 'eye']);
  });
});

describe('splitBudget', () => {
  it('gives the focus 60 % and shares the rest', () => {
    expect(splitBudget('reading', 1000, 600)).toEqual({ reading: 600, memory: 200, eye: 200 });
    expect(splitBudget('balanced', 900, 600).eye).toBe(300);
  });
  it('never makes eye work the focus', () => {
    expect(focusSequence(null)).toEqual(Array(5).fill('balanced'));
    expect(focusSequence(['eye', 'memory', 'reading'])).toEqual(['memory', 'reading', 'memory', 'balanced', 'reading']);
  });
  it('caps eye time and hands the surplus to the other areas', () => {
    expect(splitBudget('eye', 1800, 300)).toEqual({ reading: 750, memory: 750, eye: 300 });
    expect(splitBudget('balanced', 900, 0)).toEqual({ reading: 450, memory: 450, eye: 0 });
  });
});

describe('buildWeeklyPlan', () => {
  it('covers seven days with two rest days and a reason for each choice', () => {
    const p = plan();
    expect(p.days).toHaveLength(WEEK_DAYS);
    expect(p.days.filter((d) => d.kind === 'rest')).toHaveLength(2);
    expect(p.days.filter((d) => d.kind === 'rest').every((d) => d.steps.length === 0)).toBe(true);
    expect(p.reasons.map((r) => r.key)).toEqual(expect.arrayContaining(['noData', 'eyeLimit', 'goal', 'rest']));
    expect(p.days.filter((d) => d.kind === 'train').every((d) => d.focus === 'balanced')).toBe(true);
  });
  it('only uses existing exercises in a valid phase order and no reading test as a regular step', () => {
    const order = ['test', 'warmup', 'reading', 'memory', 'cooldown'];
    for (const d of plan({ weeklyDue: true }).days) {
      let at = -1;
      d.steps.forEach((s) => {
        expect(exercises.some((e) => e.id === s.exerciseId)).toBe(true);
        const i = order.indexOf(s.phase);
        expect(i).toBeGreaterThanOrEqual(at);
        at = i;
        if (s.exerciseId === 'reading-normal') expect(s.phase).toBe('test');
      });
    }
  });
  it('never exceeds the daily eye limit, even with a low limit or an eye focus', () => {
    const weakEye = [run('reading-rsvp', 1, 90), run('memory-digits', 1, 90), run('eye-schulte', 1, 5)];
    for (const limit of [10, 5, 2, 0]) {
      const p = plan({ results: weakEye, eyeLimitMin: limit, dailyGoalMin: 30 });
      expect(p.days.every((d) => d.focus !== 'eye')).toBe(true);
      p.days.forEach((d) => expect(d.eyeSeconds / 60).toBeLessThanOrEqual(limit));
    }
  });
  it('subtracts eye time already trained today', () => {
    const p = plan({ todayEyeMin: 9.5, todayMin: 3 });
    expect(p.days[0].eyeSeconds / 60).toBeLessThanOrEqual(0.5);
    expect(p.days[1].eyeSeconds).toBeGreaterThan(0);
  });
  it('marks today done when the goal is reached', () => {
    const p = plan({ todayMin: 15 });
    expect(p.days[0]).toMatchObject({ kind: 'done', steps: [] });
    expect(p.days[1].kind).toBe('train');
  });
  it('shifts time towards the weakest area', () => {
    const r = [run('reading-rsvp', 1, 90), run('eye-schulte', 1, 80), run('memory-digits', 1, 10)];
    const p = plan({ results: r, dailyGoalMin: 20 });
    expect(p.reasons[0]).toEqual({ key: 'weak', category: 'memory' });
    const train = p.days.filter((d) => d.kind === 'train');
    expect(train.filter((d) => d.focus === 'memory')).toHaveLength(2);
    expect(train.filter((d) => d.focus === 'reading')).toHaveLength(2);
    const memoryDay = train.find((d) => d.focus === 'memory');
    expect(mins(memoryDay, 'memory')).toBeGreaterThan(mins(memoryDay, 'reading'));
  });
  it('puts a struggling exercise first and explains it', () => {
    const r = [run('memory-words', 3, 10, false), run('memory-words', 2, 10, false), run('memory-words', 1, 10, false), run('reading-rsvp', 1, 90), run('eye-schulte', 1, 90)];
    const p = plan({ results: r });
    expect(p.reasons).toContainEqual({ key: 'struggling', exerciseId: 'memory-words' });
    const first = p.days.find((d) => d.kind === 'train' && d.steps.some((s) => s.phase === 'memory'));
    expect(first.steps.find((s) => s.phase === 'memory').exerciseId).toBe('memory-words');
  });
  it('lists neglected areas', () => {
    const p = plan({ results: [run('reading-rsvp', 1, 60), run('memory-digits', 25, 60), run('eye-schulte', 25, 60)] });
    expect(p.reasons.filter((r) => r.key === 'neglected').map((r) => r.category)).toEqual(['memory', 'eye']);
    expect(p.reasons.find((r) => r.key === 'weak').category).not.toBe('eye');
  });
  it('skips flashing exercises without the opt-in', () => {
    const ids = (o) => plan({ dailyGoalMin: 30, ...o }).days.flatMap((d) => d.steps.map((s) => s.exerciseId));
    expect(ids({ allowFlashing: false })).not.toContain('eye-peripheral');
  });
  it('starts the week with the reading test when it is due', () => {
    const p = plan({ weeklyDue: true });
    expect(p.days[0].test).toBe(true);
    expect(p.days[0].steps[0]).toEqual({ exerciseId: 'reading-normal', phase: 'test' });
    expect(p.reasons).toContainEqual({ key: 'test', n: 0 });
  });
  it('plans the test on the day it falls due and never on a rest day', () => {
    for (const ago of [6, 5, 4, 3, 2, 1]) {
      const p = plan({ results: [run('reading-normal', ago, 50)] });
      const t = p.days.filter((d) => d.test);
      expect(t).toHaveLength(1);
      expect(t[0].kind).toBe('train');
      expect(t[0].offset).toBe(7 - ago);
    }
    expect(plan({ results: [run('reading-normal', 6, 50)] }).days.filter((d) => d.kind === 'rest')).toHaveLength(2);
  });
  it('rotates exercises over the week and keeps day lengths near the goal', () => {
    const p = plan({ dailyGoalMin: 15 });
    const train = p.days.filter((d) => d.kind === 'train');
    expect(new Set(train.map((d) => d.steps.map((s) => s.exerciseId).join())).size).toBeGreaterThan(2);
    train.forEach((d) => {
      expect(d.seconds / 60).toBeGreaterThan(6);
      expect(d.seconds / 60).toBeLessThan(21);
    });
  });
  it('always closes an eye block with a calm exercise', () => {
    const p = plan();
    p.days.filter((d) => d.steps.some((s) => catOf(s.exerciseId) === 'eye')).forEach((d) => {
      const last = d.steps.filter((s) => catOf(s.exerciseId) === 'eye').at(-1);
      expect(last.phase).toBe('cooldown');
      expect(COMFORT_EYE).toContain(last.exerciseId);
    });
  });
});

describe('session from the weekly plan', () => {
  it('starts with prepared steps', () => {
    localStorage.clear();
    setActivePinia(createPinia());
    const s = useSessionStore();
    const steps = plan().days[0].steps;
    s.startSteps('weekly', steps);
    expect(s.state.planId).toBe('weekly');
    expect(s.total).toBe(steps.length);
    expect(s.resumable).toBe(true);
  });
});
