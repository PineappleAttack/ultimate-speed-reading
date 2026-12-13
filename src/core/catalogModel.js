/** Pure helpers for the exercise catalog (grouping, filtering, ordering). */

export const CATEGORIES = ['reading', 'eye', 'memory'];

/** Exercises with priority "should" are optional extras on top of the core set. */
export const isOptional = (e) => e.priority !== 'must';

const norm = (s) => s.toLocaleLowerCase('de').normalize('NFD').replace(/[̀-ͯ]/g, '');

/**
 * Build the catalog rows: one entry per exercise with its progress info.
 * @param {object[]} exercises registry entries
 * @param {object[]} results stored results
 * @param {Record<string,{level:number}>} levels
 */
export function buildRows(exercises, results, levels) {
  const byEx = new Map();
  for (const r of results) {
    const list = byEx.get(r.exerciseId) ?? [];
    list.push(r);
    byEx.set(r.exerciseId, list);
  }
  return exercises.map((e) => {
    const list = (byEx.get(e.id) ?? []).sort((a, b) => a.timestamp - b.timestamp);
    return {
      e,
      tried: list.length > 0,
      runs: list.length,
      lastScore: list.length ? (list.at(-1).progressScore ?? null) : null,
      level: e.adaptive ? (levels[e.id]?.level ?? e.startLevel) : null,
      optional: isOptional(e),
    };
  });
}

/**
 * Filter and order rows.
 * @param {object[]} rows from buildRows
 * @param {{ query?:string, category?:string, onlyNew?:boolean, hideOptional?:boolean, recommendedId?:string, favorites?:string[], text:(row:object)=>string }} f
 */
export function filterRows(rows, { query = '', category = 'all', onlyNew = false, hideOptional = false, recommendedId = '', favorites = [], text }) {
  const q = norm(query.trim());
  const favs = new Set(favorites);
  return rows
    .filter((r) => category === 'all' || r.e.category === category)
    .filter((r) => !onlyNew || !r.tried)
    .filter((r) => !hideOptional || !r.optional)
    .filter((r) => !q || norm(`${r.e.code} ${text(r)}`).includes(q))
    .map((r, i) => ({ r, i }))
    .sort((a, b) => rank(a.r, recommendedId, favs) - rank(b.r, recommendedId, favs) || a.i - b.i)
    .map((x) => x.r);
}

/** Favorites first, then recommended, then core exercises, then optional ones; registry order inside each group. */
function rank(r, recommendedId, favs) {
  if (favs.has(r.e.id)) return -1;
  if (r.e.id === recommendedId) return 0;
  return r.optional ? 2 : 1;
}
