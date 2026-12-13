import { describe, it, expect, beforeEach, vi } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';
import { PLANS, getPlan, buildSteps, plannedSeconds, suggestPlan } from '@/data/plans.js';
import { exercises, getExercise } from '@/exercises/registry.js';
import { useSessionStore } from '@/stores/session.js';
import { notifyDailyGoal, notifyWeeklyTest, requestNotifications, notificationsSupported } from '@/core/notify.js';

describe('plans', () => {
  it('only reference existing exercises and follow warm-up, reading, memory, cool-down', () => {
    const order = ['warmup', 'reading', 'memory', 'cooldown'];
    for (const p of PLANS) {
      let last = -1;
      for (const s of p.steps) {
        expect(getExercise(s.exerciseId)).toBeTruthy();
        const i = order.indexOf(s.phase);
        expect(i).toBeGreaterThanOrEqual(last);
        last = i;
      }
      expect(p.steps[0].phase).toBe('warmup');
      expect(p.steps.at(-1).phase).toBe('cooldown');
    }
  });
  it('plan lengths match their names within a realistic margin', () => {
    for (const p of PLANS) {
      const min = plannedSeconds(p.steps, exercises) / 60;
      expect(min).toBeGreaterThan(p.minutes * 0.55);
      expect(min).toBeLessThan(p.minutes * 1.1);
    }
    expect(PLANS.map((p) => p.minutes)).toEqual([15, 20, 30]);
  });
  it('keeps eye work in a plan under the daily limit', () => {
    for (const p of PLANS) {
      const eye = p.steps.filter((s) => getExercise(s.exerciseId).category === 'eye');
      expect(plannedSeconds(eye, exercises) / 60).toBeLessThanOrEqual(10);
    }
  });
  it('puts the weekly test first and skips flashing exercises without opt-in', () => {
    const adv = getPlan('advanced');
    const off = buildSteps(adv, { weeklyDue: true, allowFlashing: false, exercises });
    expect(off[0]).toEqual({ exerciseId: 'reading-normal', phase: 'test' });
    expect(off.some((s) => s.exerciseId === 'eye-peripheral')).toBe(false);
    const on = buildSteps(adv, { weeklyDue: false, allowFlashing: true, exercises });
    expect(on.some((s) => s.exerciseId === 'eye-peripheral')).toBe(true);
    expect(on[0].phase).toBe('warmup');
  });
  it('suggests a plan from the baseline', () => {
    expect(suggestPlan(NaN)).toBe('beginner');
    expect(suggestPlan(180)).toBe('beginner');
    expect(suggestPlan(260)).toBe('intermediate');
    expect(suggestPlan(480)).toBe('advanced');
  });
});

describe('session store', () => {
  beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); });
  const opts = { weeklyDue: false, allowFlashing: false };

  it('walks through the steps and only advances for the current exercise', () => {
    const s = useSessionStore();
    s.start('beginner', opts);
    expect(s.resumable).toBe(true);
    const first = s.current.exerciseId;
    expect(s.completeCurrent('memory-digits', 'x')).toBe(false);
    expect(s.completeCurrent(first, 'r1')).toBe(true);
    expect(s.state.index).toBe(1);
    expect(s.state.resultIds).toEqual(['r1']);
    s.skip();
    expect(s.state.index).toBe(2);
  });
  it('finishes after the last step and can be cleared', () => {
    const s = useSessionStore();
    s.start('beginner', opts);
    while (s.current) s.skip();
    expect(s.finished).toBe(true);
    expect(s.resumable).toBe(false);
    s.clear();
    expect(s.state.active).toBe(false);
    expect(localStorage.getItem('speedr.session.v1')).toBeNull();
  });
  it('survives a reload (resume)', () => {
    const a = useSessionStore();
    a.start('intermediate', { weeklyDue: true, allowFlashing: false });
    a.skip();
    setActivePinia(createPinia());
    const b = useSessionStore();
    expect(b.resumable).toBe(true);
    expect(b.state.index).toBe(1);
    expect(b.state.steps[0].exerciseId).toBe('reading-normal');
  });
  it('drops a session from an earlier day and rejects unknown plans', () => {
    const old = { active: true, planId: 'beginner', steps: [{ exerciseId: 'eye-schulte', phase: 'warmup' }], index: 0, day: '2000-01-01', resultIds: [] };
    localStorage.setItem('speedr.session.v1', JSON.stringify(old));
    expect(useSessionStore().state.active).toBe(false);
    expect(() => useSessionStore().start('nope', opts)).toThrow();
  });
});

describe('notifications', () => {
  it('stay silent without support or permission, and show at most once a day', () => {
    const base = { enabled: true, due: true, lastDay: null, today: 'd1', title: 't', body: 'b' };
    expect(notificationsSupported()).toBe(false);
    expect(notifyWeeklyTest(base)).toBe(false);
    const shown = vi.fn();
    vi.stubGlobal('Notification', Object.assign(function N(...a) { shown(...a); }, { permission: 'granted', requestPermission: async () => 'granted' }));
    expect(notifyWeeklyTest(base)).toBe(true);
    expect(shown).toHaveBeenCalledWith('t', { body: 'b' });
    expect(notifyWeeklyTest({ ...base, lastDay: 'd1' })).toBe(false);
    expect(notifyWeeklyTest({ ...base, enabled: false })).toBe(false);
    expect(notifyWeeklyTest({ ...base, due: false })).toBe(false);
    expect(notifyDailyGoal({ ...base, lastDay: 'd1' })).toBe(false);
    expect(notifyDailyGoal(base)).toBe(true);
    vi.unstubAllGlobals();
  });
  it('asks for permission only when needed', async () => {
    expect(await requestNotifications()).toBe(false);
    const ask = vi.fn(async () => 'granted');
    vi.stubGlobal('Notification', { permission: 'default', requestPermission: ask });
    expect(await requestNotifications()).toBe(true);
    expect(ask).toHaveBeenCalled();
    vi.stubGlobal('Notification', { permission: 'denied', requestPermission: ask });
    expect(await requestNotifications()).toBe(false);
    vi.stubGlobal('Notification', { permission: 'granted', requestPermission: ask });
    expect(await requestNotifications()).toBe(true);
    vi.stubGlobal('Notification', { permission: 'default', requestPermission: async () => { throw new Error('x'); } });
    expect(await requestNotifications()).toBe(false);
    vi.unstubAllGlobals();
  });
});
