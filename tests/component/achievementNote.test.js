import { describe, it, expect, beforeEach } from 'vitest';
import { mount } from '@vue/test-utils';
import { setActivePinia, createPinia } from 'pinia';
import { createRouter, createMemoryHistory } from 'vue-router';
import { i18n } from '@/i18n/index.js';
import AchievementNote from '@/components/common/AchievementNote.vue';
import AchievementsView from '@/views/AchievementsView.vue';
import { useProgressStore } from '@/stores/progress.js';
import { useSettingsStore } from '@/stores/settings.js';

const router = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/:p(.*)*', component: { template: '<i/>' } }] });
const mk = (comp) => mount(comp, { global: { plugins: [i18n, router()] } });
const run = { id: 'a', exerciseId: 'reading-rsvp', timestamp: Date.now() - 1000, durationMs: 1000, raw: {} };

describe('AchievementNote', () => {
  beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); i18n.global.locale.value = 'de'; });

  it('is hidden until something new was earned, then announces it politely', async () => {
    const progress = useProgressStore();
    const settings = useSettingsStore();
    settings.achievementsSeen = [];
    const w = mk(AchievementNote);
    expect(w.find('aside').exists()).toBe(false);
    progress.results = [run];
    await w.vm.$nextTick();
    const note = w.find('aside');
    expect(note.attributes('role')).toBe('status');
    expect(note.text()).toContain('Erster Schritt');
  });

  it('does not announce achievements that existed before tracking started', async () => {
    const progress = useProgressStore();
    progress.results = [run];
    await progress.addResult({ ...run, id: 'b', exerciseId: 'eye-schulte', timestamp: Date.now() });
    expect(useSettingsStore().achievementsSeen).toEqual(['firstRun']);
    expect(progress.pendingAchievementList).toEqual([]);
    await progress.addResult({ ...run, id: 'c', exerciseId: 'memory-digits', timestamp: Date.now() });
    expect(progress.pendingAchievementList.map((a) => a.id)).toEqual(['explorer']);
  });

  it('baselines on first load and marks news as seen on dismiss', async () => {
    const progress = useProgressStore();
    const settings = useSettingsStore();
    progress.results = [run];
    progress.acknowledgeAchievements();
    expect(settings.achievementsSeen).toContain('firstRun');
    expect(progress.pendingAchievementList).toEqual([]);
  });

  it('lists earned and open achievements in English', async () => {
    i18n.global.locale.value = 'en';
    const progress = useProgressStore();
    progress.results = [run];
    const w = mk(AchievementsView);
    expect(w.find('h1').text()).toBe('Achievements');
    expect(w.find('[data-test="earned"]').text()).toContain('First step');
    expect(w.find('[data-test="open"]').text()).toContain('3 training days');
    expect(w.find('[data-test="summary"]').text()).toMatch(/^1 of \d+ reached$/);
  });
});
