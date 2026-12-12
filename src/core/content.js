/**
 * Loads content JSON from /content/<lang>/. Files are listed in index.json
 * so the app and the offline cache know what exists.
 */
const cache = new Map();

async function getJson(url) {
  if (cache.has(url)) return cache.get(url);
  if (__SINGLE_FILE__) {
    const { inlineContent } = await import('./contentInline.js');
    const data = inlineContent(url.slice(url.indexOf('content/') + 'content/'.length));
    if (!data) throw new Error(`Inhalt konnte nicht geladen werden: ${url}`);
    cache.set(url, data);
    return data;
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Inhalt konnte nicht geladen werden: ${url}`);
  const json = await res.json();
  cache.set(url, json);
  return json;
}

const base = (lang) => `${import.meta.env.BASE_URL}content/${lang}`;

/** @param {'baseline'|'training'|'stories'|'sentences'|'wordlists'} pool @param {string} [lang] */
export async function loadPool(pool, lang = 'de') {
  const index = await getJson(`${base(lang)}/index.json`);
  const files = index[pool];
  if (Array.isArray(files)) {
    return Promise.all(files.map((f) => getJson(`${base(lang)}/${pool}/${f}`)));
  }
  return getJson(`${base(lang)}/${files}`);
}
