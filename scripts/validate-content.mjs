// Validates the content files with the same text functions the app uses.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { countWords, lix } from '../src/core/text.js';

const POOLS = {
  baseline: { questions: 8, minWords: 400, maxWords: 600, lix: [37, 43] },
  training: { questions: 5, minWords: 300, maxWords: 800 },
  stories: { questions: 5, minWords: 110, maxWords: 190 },
};
const TRAINING_LEVEL_LIX = { 1: [0, 35], 2: [35, 45], 3: [45, Infinity] };
// English prose scores lower on LIX than German, so English has its own bands.
const EN_BASELINE_LIX = [26, 40];
const EN_TRAINING_LEVEL_LIX = { 1: [0, 26], 2: [26, 40], 3: [40, Infinity] };

/**
 * @param {string} root content directory for one language
 * @returns {{ errors: string[], warnings: string[], stats: object[] }}
 */
export function validateContent(root) {
  const errors = [];
  const warnings = [];
  const stats = [];
  const ids = new Set();
  const lang = basename(root);
  const index = JSON.parse(readFileSync(join(root, 'index.json'), 'utf8'));

  for (const [pool, rule] of Object.entries(POOLS)) {
    const dir = join(root, pool);
    const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : [];
    if (JSON.stringify(files) !== JSON.stringify([...(index[pool] ?? [])].sort())) {
      errors.push(`${pool}: index.json does not match the files in the folder`);
    }
    const answerPositions = [0, 0, 0, 0];
    for (const f of files) {
      const where = `${pool}/${f}`;
      let d;
      try { d = JSON.parse(readFileSync(join(dir, f), 'utf8')); } catch { errors.push(`${where}: invalid JSON`); continue; }
      const err = (m) => errors.push(`${where}: ${m}`);
      if (typeof d.id !== 'string' || !d.id) err('missing id');
      else if (ids.has(d.id)) err(`duplicate id ${d.id}`);
      else ids.add(d.id);
      if (d.id && f !== `${d.id}.json`) err('file name must equal the id');
      if (d.pool !== pool) err(`pool must be "${pool}"`);
      if (d.lang !== lang) err(`lang must be "${lang}"`);
      if (!d.title) err('missing title');
      if (!d.source) err('missing source');
      if (typeof d.text !== 'string') { err('missing text'); continue; }

      const words = countWords(d.text);
      const l = lix(d.text);
      stats.push({ id: d.id, pool, words, lix: Math.round(l * 10) / 10 });
      if (words < rule.minWords || words > rule.maxWords) err(`${words} words, expected ${rule.minWords}-${rule.maxWords}`);
      if (pool === 'baseline') {
        if (d.level !== null) err('baseline level must be null');
        const band = lang === 'en' ? EN_BASELINE_LIX : rule.lix;
        if (l < band[0] || l > band[1]) err(`LIX ${l.toFixed(1)} outside ${band[0]}-${band[1]}`);
      } else if (pool === 'stories') {
        if (d.level !== null) err('story level must be null');
      } else {
        const band = (lang === 'en' ? EN_TRAINING_LEVEL_LIX : TRAINING_LEVEL_LIX)[d.level];
        if (!band) err('training level must be 1, 2 or 3');
        else if (l < band[0] || l >= band[1]) err(`LIX ${l.toFixed(1)} does not fit level ${d.level}`);
      }

      if (!Array.isArray(d.questions) || d.questions.length !== rule.questions) {
        err(`needs exactly ${rule.questions} questions`);
        continue;
      }
      d.questions.forEach((q, i) => {
        const qe = (m) => err(`question ${i + 1}: ${m}`);
        if (!q.q || typeof q.q !== 'string') qe('missing text');
        if (!Array.isArray(q.options) || q.options.length !== 4) return qe('needs exactly 4 options');
        if (new Set(q.options).size !== 4) qe('options must be different');
        if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer > 3) return qe('answer must be 0..3 (exactly one correct)');
        answerPositions[q.answer] += 1;
        const lens = q.options.map((o) => o.length);
        const correct = lens[q.answer];
        if (correct === Math.max(...lens) && correct > 2 * (lens.reduce((a, b) => a + b, 0) - correct) / 3) {
          warnings.push(`${where}: question ${i + 1}: correct answer is much longer than the others`);
        }
      });
    }
    const total = answerPositions.reduce((a, b) => a + b, 0);
    if (total >= 20 && Math.max(...answerPositions) > total * 0.4) {
      warnings.push(`${pool}: correct answers are unevenly distributed ${answerPositions.join('/')}`);
    }
  }
  const listFile = join(root, 'wordlists.json');
  if (existsSync(listFile)) {
    const lists = JSON.parse(readFileSync(listFile, 'utf8'));
    const all = (lists.levels ?? []).flat();
    if ((lists.levels ?? []).length !== 3) errors.push('wordlists.json: needs 3 levels');
    if (all.some((w) => typeof w !== 'string' || !w.trim())) errors.push('wordlists.json: empty or invalid word');
    if (new Set(all).size !== all.length) errors.push('wordlists.json: duplicate words');
    if (all.length < 60) errors.push(`wordlists.json: ${all.length} words, expected at least 60`);
  }
  const sentFile = join(root, 'sentences.json');
  if (existsSync(sentFile)) {
    const list = JSON.parse(readFileSync(sentFile, 'utf8')).sentences ?? [];
    const seen = new Set();
    for (const s of list) {
      if (!s.id || seen.has(s.id) || ids.has(s.id)) errors.push(`sentences.json: missing or duplicate id ${s.id}`);
      seen.add(s.id);
      const n = countWords(s.text ?? '');
      if (n < 5 || n > 15) errors.push(`sentences.json: ${s.id} has ${n} words, expected 5-15`);
    }
    if (list.length < 40) errors.push(`sentences.json: ${list.length} sentences, expected at least 40`);
  }
  return { errors, warnings, stats };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const root = process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'content', 'de');
  const { errors, warnings, stats } = validateContent(root);
  stats.forEach((s) => console.log(`${s.id}  ${String(s.words).padStart(4)} words  LIX ${s.lix}`));
  warnings.forEach((w) => console.warn(`warning: ${w}`));
  errors.forEach((e) => console.error(`error: ${e}`));
  if (errors.length) { console.error(`${errors.length} content error(s)`); process.exit(1); }
  console.log(`Content OK (${stats.length} texts)`);
}
