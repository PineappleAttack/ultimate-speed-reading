import { describe, it, expect } from 'vitest';
import { mount } from '@vue/test-utils';
import { i18n } from '@/i18n/index.js';
import ComprehensionQuiz from '@/components/exercise/ComprehensionQuiz.vue';

const questions = [
  { q: 'Eins?', options: ['a', 'b', 'c', 'd'], answer: 1 },
  { q: 'Zwei?', options: ['a', 'b', 'c', 'd'], answer: 3 },
];

describe('ComprehensionQuiz', () => {
  it('walks through the questions and reports the score', async () => {
    const w = mount(ComprehensionQuiz, { props: { questions }, global: { plugins: [i18n] } });
    expect(w.text()).toContain('Frage 1 von 2');
    const next = () => w.findAll('button').at(-1);
    expect(next().attributes('disabled')).toBeDefined();
    await w.findAll('[role=radio]')[1].trigger('click');
    expect(w.findAll('[role=radio]')[1].attributes('aria-checked')).toBe('true');
    await next().trigger('click');
    expect(w.text()).toContain('Frage 2 von 2');
    await w.findAll('[role=radio]')[0].trigger('click');
    await next().trigger('click');
    expect(w.emitted('done')[0][0]).toEqual({ correct: 1, total: 2 });
  });
});
