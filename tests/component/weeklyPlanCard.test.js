import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { setActivePinia, createPinia } from 'pinia';
import { i18n } from '@/i18n/index.js';
import WeeklyPlanCard from '@/components/common/WeeklyPlanCard.vue';
import { useProgressStore } from '@/stores/progress.js';
import { useSessionStore } from '@/stores/session.js';

const push = vi.fn();
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }));

const mk = () => mount(WeeklyPlanCard, { global: { plugins: [i18n] } });

describe('WeeklyPlanCard', () => {
  beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); push.mockClear(); i18n.global.locale.value = 'de'; });

  it('shows seven labelled days and the reasons', () => {
    const w = mk();
    expect(w.find('h2').text()).toBe('Deine Woche');
    expect(w.find('ol.days').attributes('aria-label')).toBeTruthy();
    expect(w.findAll('li.day')).toHaveLength(7);
    expect(w.findAll('.why li').length).toBeGreaterThanOrEqual(4);
    expect(w.text()).toContain('Ruhetag');
    expect(w.text()).toContain('Heute');
  });
  it('explains the weakest area in English', async () => {
    i18n.global.locale.value = 'en';
    const progress = useProgressStore();
    const t = Date.now() - 3600_000;
    progress.results = [
      { exerciseId: 'reading-rsvp', timestamp: t, progressScore: 90, passed: true, durationMs: 1000 },
      { exerciseId: 'memory-digits', timestamp: t, progressScore: 10, passed: true, durationMs: 1000 },
    ];
    const w = mk();
    await flushPromises();
    expect(w.find('h2').text()).toBe('Your week');
    expect(w.text()).toContain('weakest area right now is Memory');
  });
  it('starts today’s session with its steps', async () => {
    const w = mk();
    await w.find('button').trigger('click');
    const s = useSessionStore();
    expect(s.state.planId).toBe('weekly');
    expect(s.total).toBeGreaterThan(0);
    expect(push).toHaveBeenCalledWith('/session');
  });
  it('offers no start button when today is done', () => {
    const progress = useProgressStore();
    progress.results = [{ exerciseId: 'reading-rsvp', timestamp: Date.now(), progressScore: 50, passed: true, durationMs: 60 * 60_000 }];
    const w = mk();
    expect(w.find('button').exists()).toBe(false);
    expect(w.text()).toContain('Tagesziel erreicht');
  });
});
