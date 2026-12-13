import { describe, it, expect } from 'vitest';
import { exercises } from '@/exercises/registry.js';
import { buildRows, filterRows, CATEGORIES, isOptional } from '@/core/catalogModel.js';

const text = (r) => r.e.id;
const rows = (results = [], levels = {}) => buildRows(exercises, results, levels);

describe('catalog model', () => {
  it('has one row per exercise, all in known categories', () => {
    const r = rows();
    expect(r).toHaveLength(exercises.length);
    expect(r.every((x) => CATEGORIES.includes(x.e.category))).toBe(true);
  });
  it('marks untried exercises and picks up the last score and level', () => {
    const id = exercises.find((e) => e.adaptive).id;
    const r = rows(
      [{ exerciseId: id, timestamp: 2, progressScore: 70 }, { exerciseId: id, timestamp: 1, progressScore: 40 }],
      { [id]: { level: 7 } },
    ).find((x) => x.e.id === id);
    expect(r.tried).toBe(true);
    expect(r.lastScore).toBe(70);
    expect(r.level).toBe(7);
    expect(rows().filter((x) => !x.tried)).toHaveLength(exercises.length);
  });
  it('treats "should" exercises as optional', () => {
    expect(isOptional({ priority: 'should' })).toBe(true);
    expect(isOptional({ priority: 'must' })).toBe(false);
  });
  it('filters by category, newness, optional and query (accent-insensitive)', () => {
    const base = { text, recommendedId: '' };
    const all = rows();
    expect(filterRows(all, { ...base, category: 'eye' }).every((r) => r.e.category === 'eye')).toBe(true);
    expect(filterRows(all, { ...base, hideOptional: true }).every((r) => !r.optional)).toBe(true);
    const tried = rows([{ exerciseId: exercises[0].id, timestamp: 1, progressScore: 1 }]);
    expect(filterRows(tried, { ...base, onlyNew: true }).some((r) => r.e.id === exercises[0].id)).toBe(false);
    expect(filterRows(all, { ...base, query: exercises[3].code.toLowerCase() }).map((r) => r.e.id)).toContain(exercises[3].id);
    expect(filterRows(all, { ...base, query: 'zzzzqx' })).toEqual([]);
    expect(filterRows(all, { ...base, query: 'mude', text: () => 'Müde Augen' }).length).toBe(all.length);
    expect(filterRows(all, { ...base, query: 'MÜDE', text: () => 'mude augen' }).length).toBe(all.length);
  });
  it('orders recommended first, then core, then optional, keeping registry order', () => {
    const rec = exercises.filter((e) => e.priority === 'should').at(-1).id;
    const out = filterRows(rows(), { text, recommendedId: rec });
    expect(out[0].e.id).toBe(rec);
    const rest = out.slice(1);
    const firstOptional = rest.findIndex((r) => r.optional);
    expect(rest.slice(firstOptional).every((r) => r.optional)).toBe(true);
    const core = rest.slice(0, firstOptional).map((r) => r.e.id);
    expect(core).toEqual(exercises.filter((e) => e.priority === 'must').map((e) => e.id));
  });
  it('puts favorites before everything else, including the recommended one', () => {
    const opt = exercises.filter((e) => e.priority === 'should').at(-1).id;
    const rec = exercises[0].id;
    const out = filterRows(rows(), { text, recommendedId: rec, favorites: [opt] });
    expect(out.map((r) => r.e.id).slice(0, 2)).toEqual([opt, rec]);
  });
});
