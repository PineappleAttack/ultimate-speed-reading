import { describe, it, expect } from 'vitest';
import { mount } from '@vue/test-utils';
import { defineComponent, h, nextTick } from 'vue';
import { useThemeColors } from '@/core/useThemeColors.js';

const Probe = defineComponent({
  setup() {
    const colors = useThemeColors();
    return () => h('span', colors.value.accent);
  },
});

describe('useThemeColors', () => {
  it('follows theme changes on the root element', async () => {
    document.documentElement.style.setProperty('--c-accent', '#aa0000');
    const wrapper = mount(Probe);
    expect(wrapper.text()).toBe('#aa0000');
    document.documentElement.style.setProperty('--c-accent', '#00aa00');
    document.documentElement.setAttribute('data-theme', 'dark');
    await new Promise((r) => setTimeout(r, 0));
    await nextTick();
    expect(wrapper.text()).toBe('#00aa00');
    wrapper.unmount();
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.style.removeProperty('--c-accent');
  });
});
