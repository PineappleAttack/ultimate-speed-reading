import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import de from '@/i18n/de.json';
import en from '@/i18n/en.json';

const keys = (o, pre = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? keys(v, `${pre}${k}.`) : [`${pre}${k}`]));

const has = (key) => key.split('.').reduce((o, k) => (o && k in o ? o[k] : undefined), de) !== undefined;

function walk(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

describe('i18n', () => {
  it('has every literal key used in the source', () => {
    const files = walk('src').filter((f) => /\.(vue|js)$/.test(f));
    const missing = [];
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      for (const m of src.matchAll(/(?<![\w.])\$?t\(\s*'([a-zA-Z0-9_.]+)'/g)) {
        if (!has(m[1])) missing.push(`${f}: ${m[1]}`);
      }
      for (const m of src.matchAll(/(?:titleKey|instructionsKey):\s*'([a-zA-Z0-9_.]+)'/g)) {
        if (!has(m[1])) missing.push(`${f}: ${m[1]}`);
      }
    }
    expect(missing).toEqual([]);
  });
  it('has category names for all categories', () => {
    for (const c of ['reading', 'eye', 'memory']) expect(has(`category.${c}`)).toBe(true);
  });
  it('English has exactly the same keys as German', () => {
    expect(keys(en).sort()).toEqual(keys(de).sort());
  });
});

describe('detectLanguage', () => {
  it('uses English for English browsers and German otherwise', async () => {
    const { detectLanguage } = await import('@/stores/settings.js');
    expect(detectLanguage({ languages: ['en-GB', 'de'] })).toBe('en');
    expect(detectLanguage({ languages: ['de-AT'] })).toBe('de');
    expect(detectLanguage({ language: 'fr-FR' })).toBe('de');
    expect(detectLanguage(null)).toBe('de');
  });
});
