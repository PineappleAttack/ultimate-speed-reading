import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { setActivePinia, createPinia } from 'pinia';
import { nextTick } from 'vue';
import { i18n } from '@/i18n/index.js';
import HelperReader from '@/components/helper/HelperReader.vue';
import { useSettingsStore } from '@/stores/settings.js';

const sentence = (n) => `Satz ${n} hat genau sieben kurze Wörter hier.`;
const text = (n) => Array.from({ length: n }, (_, i) => sentence(i)).join(' ');
const doc = (n = 6) => ({ id: 'd1', title: 'Testtext', lang: 'de', chapters: [{ title: 'k', text: text(n) }] });

let settings;
function mountReader(props = {}) {
  return mount(HelperReader, {
    props: { doc: doc(), ...props },
    global: { plugins: [i18n], stubs: { RouterLink: { template: '<a><slot /></a>' } } },
    attachTo: document.body,
  });
}
const tick = async (ms) => { vi.advanceTimersByTime(ms); await nextTick(); };
const lastEmit = (w, name) => w.emitted(name)?.at(-1)?.[0];

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  setActivePinia(createPinia());
  settings = useSettingsStore();
  settings.helperRamp = false;
  settings.helperBreakMin = 0;
});
afterEach(() => { vi.useRealTimers(); document.body.innerHTML = ''; });

describe('HelperReader', () => {
  it('does not start by itself and shows words one at a time after Start', async () => {
    settings.helperMode = 'rsvp';
    const w = mountReader();
    await tick(2000);
    expect(w.find('.rsvp__word').text().replace(/\s/g, '')).toBe('Satz'); // shows the first word, still waiting
    expect(w.findAll('button').some((b) => b.text() === 'Pause')).toBe(false);
    await w.findAll('button').find((b) => b.text() === 'Start').trigger('click');
    await tick(10);
    expect(w.find('.rsvp__word').text().replace(/\s/g, '')).toBe('Satz');
    await tick(250); // 250 WPM = 240 ms per word
    expect(w.find('.rsvp__word').text().replace(/\s/g, '')).toBe('0');
    w.unmount();
  });

  it('pauses, saves the position and reports a session', async () => {
    settings.helperMode = 'chunks';
    const w = mountReader();
    await w.findAll('button').find((b) => b.text() === 'Start').trigger('click');
    await tick(3000);
    await w.findAll('button').find((b) => b.text() === 'Pause').trigger('click');
    const pos = lastEmit(w, 'position');
    expect(pos.stop).toBe(true);
    expect(pos.index).toBeGreaterThan(3);
    const s = lastEmit(w, 'session');
    expect(s.words).toBeGreaterThan(5);
    expect(s.mode).toBe('chunks');
    expect(s.wpm).toBeGreaterThan(100);
    w.unmount();
  });

  it('switches mode without losing the position, and remembers it in settings', async () => {
    settings.helperMode = 'rsvp';
    const w = mountReader({ startIndex: 20 });
    await nextTick();
    const radios = w.findAll('[role=radio]');
    expect(radios).toHaveLength(6);
    await radios[4].trigger('click'); // highlight
    await nextTick();
    expect(settings.helperMode).toBe('highlight');
    expect(radios[4].attributes('aria-checked')).toBe('true');
    expect(w.find('.hl').exists()).toBe(true);
    expect(w.find('[data-i="20"]').classes()).toContain('hl');
    await radios[0].trigger('click'); // plain
    await nextTick();
    expect(w.find('.hl').exists()).toBe(false);
    expect(w.find('[data-i="20"]').exists()).toBe(true);
    expect(w.findAll('button').some((b) => b.text() === 'Start')).toBe(false);
    w.unmount();
  });

  it('switches mode with the number keys', async () => {
    const w = mountReader();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '4' }));
    await nextTick();
    expect(settings.helperMode).toBe('pacer');
    expect(w.find('.helper__bar').exists()).toBe(true);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '6' }));
    await nextTick();
    expect(w.find('.helper__text--col').exists()).toBe(true);
    w.unmount();
  });

  it('toggles play with the space bar', async () => {
    settings.helperMode = 'rsvp';
    const w = mountReader();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    await tick(1000);
    expect(w.findAll('button').some((b) => b.text() === 'Pause')).toBe(true);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    await nextTick();
    expect(w.findAll('button').some((b) => b.text() === 'Start')).toBe(true);
    w.unmount();
  });

  it('caps single words and chunks at 600 WPM without the opt-in, but not other modes', async () => {
    settings.photosensitivityAccepted = false;
    settings.helperMode = 'rsvp';
    settings.helperWpm = { ...settings.helperWpm, rsvp: 900, pacer: 900 };
    const w = mountReader();
    expect(w.find('.speed__val').text()).toContain('600');
    expect(w.text()).toContain('begrenzt');
    await w.findAll('[role=radio]')[3].trigger('click');
    await nextTick();
    expect(w.find('.speed__val').text()).toContain('900');
    settings.photosensitivityAccepted = true;
    await w.findAll('[role=radio]')[1].trigger('click');
    await nextTick();
    expect(w.find('.speed__val').text()).toContain('900');
    w.unmount();
  });

  it('changes the speed per mode with the buttons', async () => {
    settings.helperMode = 'rsvp';
    const w = mountReader();
    await w.find('[aria-label="Schneller"]').trigger('click');
    expect(settings.helperWpm.rsvp).toBe(275);
    expect(settings.helperWpm.chunks).toBe(300);
    w.unmount();
  });

  it('jumps by sentence with the buttons and the slider', async () => {
    settings.helperMode = 'plain';
    const w = mountReader();
    await w.findAll('button').find((b) => b.text() === 'Satz vor').trigger('click');
    expect(lastEmit(w, 'position').index).toBe(8);
    await w.findAll('button').find((b) => b.text() === 'Satz zurück').trigger('click');
    expect(lastEmit(w, 'position').index).toBe(0);
    const slider = w.find('input[type=range]');
    slider.element.value = '20';
    await slider.trigger('change');
    expect(lastEmit(w, 'position').index).toBe(20);
    w.unmount();
  });

  it('runs to the end of the text and offers to start again', async () => {
    settings.helperMode = 'rsvp';
    settings.helperWpm = { ...settings.helperWpm, rsvp: 600 };
    settings.photosensitivityAccepted = true;
    const w = mountReader({ doc: doc(3) });
    await w.findAll('button').find((b) => b.text() === 'Start').trigger('click');
    await tick(60000);
    expect(lastEmit(w, 'position').finished).toBe(true);
    expect(w.text()).toContain('Text ist zu Ende');
    await w.findAll('button').find((b) => b.text() === 'Von vorn').trigger('click');
    expect(lastEmit(w, 'position').index).toBe(0);
    w.unmount();
  });

  it('moves on to the next page while playing a long text', async () => {
    settings.helperMode = 'rsvp';
    settings.helperWpm = { ...settings.helperWpm, rsvp: 600 };
    settings.photosensitivityAccepted = true;
    const w = mountReader({ doc: doc(150) }); // about 1050 words, several pages
    await w.findAll('button').find((b) => b.text() === 'Start').trigger('click');
    await tick(60000);
    expect(lastEmit(w, 'position').index).toBeGreaterThan(450);
    w.unmount();
  });

  it('asks for a break after the set time and pauses', async () => {
    settings.helperMode = 'rsvp';
    settings.helperBreakMin = 1;
    settings.helperWpm = { ...settings.helperWpm, rsvp: 400 };
    const w = mountReader({ doc: doc(150) });
    await w.findAll('button').find((b) => b.text() === 'Start').trigger('click');
    await tick(65000);
    expect(w.find('[role=alert]').exists()).toBe(true);
    expect(w.text()).toContain('Zeit für eine Pause');
    expect(w.findAll('button').some((b) => b.text() === 'Start')).toBe(true);
    await w.findAll('button').find((b) => b.text() === 'Weiterlesen').trigger('click');
    expect(w.find('[role=alert]').exists()).toBe(false);
    w.unmount();
  });

  it('shows the speed note once', async () => {
    const w = mountReader();
    expect(w.text()).toContain('Verständnis');
    await w.findAll('button').find((b) => b.text() === 'Verstanden').trigger('click');
    expect(settings.helperNoteSeen).toBe(true);
    expect(w.text()).not.toContain('Verständnis');
    w.unmount();
  });

  it('offers a chapter menu for books and jumps to the chapter', async () => {
    settings.helperMode = 'plain';
    const book = { id: 'b', title: 'Buch', lang: 'de', chapters: [{ title: 'Eins', text: text(3) }, { title: 'Zwei', text: text(3) }, { title: 'Drei', text: text(3) }] };
    const w = mountReader({ doc: book });
    const sel = w.find('.helper__head select');
    expect(sel.findAll('option').map((o) => o.text())).toEqual(['Eins', 'Zwei', 'Drei']);
    await sel.setValue('2');
    expect(lastEmit(w, 'position').index).toBe(48);
    await nextTick();
    expect(sel.element.value).toBe('2');
    expect(w.find('[data-i="48"]').exists()).toBe(true);
    expect(w.find('[data-i="0"]').exists()).toBe(false); // chapters are separate pages
    w.unmount();
  });

  it('shows no chapter menu for a single text', () => {
    const w = mountReader();
    expect(w.find('.helper__head select').exists()).toBe(false);
    w.unmount();
  });

  it('has one labelled exit button in the sticky header that emits exit and saves the position', async () => {
    const w = mountReader();
    const btn = w.findAll('.helper__head button').find((b) => b.text() === 'Beenden');
    expect(btn).toBeTruthy();
    await btn.trigger('click');
    expect(w.emitted('exit')).toHaveLength(1);
    expect(lastEmit(w, 'position').stop).toBe(true);
    w.unmount();
  });

  it('leaves with the Escape key and stops playing', async () => {
    const w = mountReader();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(w.emitted('exit')).toHaveLength(1);
    w.unmount();
  });
});
