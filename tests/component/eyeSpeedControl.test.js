import { describe, it, expect } from 'vitest';
import { mount } from '@vue/test-utils';
import { i18n } from '@/i18n/index.js';
import EyeSpeedControl from '@/components/exercise/EyeSpeedControl.vue';

const mk = (props) => mount(EyeSpeedControl, { props: { modelValue: 'normal', ...props }, global: { plugins: [i18n] } });

describe('EyeSpeedControl', () => {
  it('is a labelled group of three radios with the current one checked', () => {
    const w = mk();
    expect(w.find('fieldset legend').text()).toBe('Tempo');
    const radios = w.findAll('input[type=radio]');
    expect(radios).toHaveLength(3);
    expect(radios.map((r) => r.element.checked)).toEqual([false, true, false]);
    expect(w.text()).toContain('Langsam');
    expect(w.find('[role=status]').text()).toBe('Tempo: Normal');
  });
  it('emits the chosen step', async () => {
    const w = mk();
    await w.findAll('input')[2].setValue(true);
    expect(w.emitted('update:modelValue')[0]).toEqual(['fast']);
  });
  it('disables fast with reduced motion', () => {
    const w = mk({ reducedMotion: true });
    expect(w.findAll('input').map((r) => r.element.disabled)).toEqual([false, false, true]);
    expect(w.text()).toContain('reduzierte Bewegung');
  });
});
