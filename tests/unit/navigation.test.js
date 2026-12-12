import { describe, it, expect, beforeEach } from 'vitest';
import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { createI18n } from 'vue-i18n';
import { createRouter, createMemoryHistory } from 'vue-router';
import de from '@/i18n/de.json';
import AppHeader from '@/components/layout/AppHeader.vue';
import ExerciseShell from '@/components/exercise/ExerciseShell.vue';

const i18n = () => createI18n({ legacy: false, locale: 'de', messages: { de } });
const router = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/:p(.*)*', component: { template: '<i/>' } }] });

describe('AppHeader', () => {
  beforeEach(() => setActivePinia(createPinia()));

  it('has five nav links, a settings link and the logo as the last item', async () => {
    const r = router(); r.push('/plan'); await r.isReady();
    const w = mount(AppHeader, { global: { plugins: [i18n(), r] } });
    expect(w.findAll('nav a')).toHaveLength(5);
    expect(w.find('a.gear').attributes('aria-label')).toBe('Einstellungen');
    const brand = w.find('a.brand');
    expect(brand.find('svg.logo').exists()).toBe(true);
    expect(brand.attributes('aria-label')).toContain('Startseite');
    // every nav icon is decorative
    w.findAll('nav svg').forEach((s) => expect(s.attributes('aria-hidden')).toBe('true'));
    expect(w.find('a[href="/plan"]').attributes('aria-current')).toBe('page');
  });
});

describe('ExerciseShell abort', () => {
  it('asks for confirmation before emitting abort', async () => {
    const w = mount(ExerciseShell, { props: { paused: false }, global: { plugins: [i18n()] } });
    await w.findAll('button').find((b) => b.text() === 'Abbrechen').trigger('click');
    expect(w.emitted('pause')).toBeTruthy();
    expect(w.emitted('abort')).toBeFalsy();
    await w.setProps({ paused: true });
    const dlg = w.find('[role="alertdialog"]');
    expect(dlg.exists()).toBe(true);
    await dlg.findAll('button').find((b) => b.text() === 'Weiter üben').trigger('click');
    expect(w.emitted('resume')).toBeTruthy();
    expect(w.emitted('abort')).toBeFalsy();
    await w.setProps({ paused: false });
    await w.setProps({ paused: true });
    await w.findAll('button').find((b) => b.text() === 'Abbrechen' && b.classes().includes('btn--danger') && w.find('.shell__pause').element.contains(b.element)).trigger('click');
    await w.find('[role="alertdialog"]').findAll('button').find((b) => b.text() === 'Ja, abbrechen').trigger('click');
    expect(w.emitted('abort')).toHaveLength(1);
  });
});
