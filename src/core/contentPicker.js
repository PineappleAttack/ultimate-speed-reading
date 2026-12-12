/**
 * Pick content that has not been seen yet. When the pool is used up,
 * show the oldest content again and flag it as repeated.
 * @template {{ id:string }} T
 * @param {T[]} pool
 * @param {Record<string, number>} seen contentId -> last seen timestamp
 * @param {() => number} [rand] random in [0,1)
 * @returns {{ item: T, repeated: boolean } | null}
 */
export function pickContent(pool, seen, rand = Math.random) {
  if (!pool.length) return null;
  const unseen = pool.filter((p) => !(p.id in seen));
  if (unseen.length) return { item: unseen[Math.floor(rand() * unseen.length)], repeated: false };
  const oldest = [...pool].sort((a, b) => seen[a.id] - seen[b.id])[0];
  return { item: oldest, repeated: true };
}
