import { describe, it, expect, beforeEach } from 'vitest';
import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { i18n } from '@/i18n/index.js';
import RelaxEyes from '@/exercises/eye/RelaxEyes.vue';
import { useSettingsStore } from '@/stores/settings.js';

const mk = () => mount(RelaxEyes, {
  props: { params: { mode: 'swinging', durationMs: 60000, periodMs: 6000 } },
  global: { plugins: [i18n] },
});

describe('RelaxEyes cue state', () => {
  beforeEach(() => { setActivePinia(createPinia()); });
  it('shows visibly that cues are off by default', () => {
    const w = mk();
    expect(w.get('[data-testid=cue-state]').text()).toContain('aus');
    expect(w.get('[data-testid=cue-state]').text()).not.toContain('an.');
    w.unmount();
  });
  it('shows the sound as on once both switches are on', async () => {
    const s = useSettingsStore();
    s.sound = true;
    s.eyeCueSound = true;
    const w = mk();
    expect(w.get('[data-testid=cue-state]').text()).toMatch(/Hinweistöne: an\./);
    w.unmount();
  });
});
