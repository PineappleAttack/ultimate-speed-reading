/**
 * Read an .epub (a zip of XHTML files) completely in the browser. Nothing is uploaded and no
 * epub markup is ever put into the page: only plain text is taken out.
 * Loaded lazily, so the zip library is not part of the main bundle.
 */
import { unzipSync, strFromU8 } from 'fflate';
import { countWords } from '@/core/text.js';
import { ImportError, MAX_CHARS } from '@/core/helper/importText.js';

export const MAX_UNZIPPED_BYTES = 100 * 1024 * 1024;
/** One entry may not inflate beyond this, and a zip may not hold more entries than this. */
export const MAX_ENTRY_BYTES = 20 * 1024 * 1024;
export const MAX_ENTRIES = 5000;

/** Encryption that only scrambles fonts is harmless. Anything else means DRM. */
const FONT_OBFUSCATION = new Set([
  'http://www.idpf.org/2008/embedding',
  'http://ns.adobe.com/pdf/enc#RC',
]);
const HTML_TYPES = new Set(['application/xhtml+xml', 'text/html']);
const BLOCK = new Set(['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'blockquote', 'pre', 'tr', 'dt', 'dd', 'figcaption', 'caption', 'section', 'article', 'header', 'footer', 'ul', 'ol', 'table', 'hr', 'br']);
const SKIP = new Set(['script', 'style', 'nav', 'svg', 'math', 'head', 'img', 'audio', 'video', 'aside', 'rt', 'rp']);

const parseXml = (text, type = 'application/xml') => {
  const doc = new DOMParser().parseFromString(text, type);
  if (doc.getElementsByTagName('parsererror').length) return null;
  return doc;
};
/** Elements by local name, whatever the namespace prefix is (dc:title, opf:item, ...). */
const byName = (root, name) => [...root.getElementsByTagName('*')].filter((e) => (e.localName ?? e.nodeName.split(':').pop()) === name);
const first = (root, name) => byName(root, name)[0] ?? null;

const dirOf = (path) => (path.includes('/') ? path.slice(0, path.lastIndexOf('/') + 1) : '');
function resolve(base, href) {
  const raw = href.split('#')[0].split('?')[0];
  let clean = raw;
  try { clean = decodeURIComponent(raw); } catch { /* keep the undecoded path */ }
  const parts = (clean.startsWith('/') ? clean.slice(1) : base + clean).split('/');
  const out = [];
  for (const p of parts) {
    if (p === '..') out.pop();
    else if (p && p !== '.') out.push(p);
  }
  return out.join('/');
}

/** Plain text of an XHTML document: one string per paragraph, no markup. */
function paragraphsOf(doc) {
  const out = [];
  let cur = '';
  const flush = () => {
    const t = cur.replace(/\s+/g, ' ').trim();
    if (t) out.push(t);
    cur = '';
  };
  const walk = (node) => {
    for (const child of node.childNodes) {
      if (child.nodeType === 3) { cur += child.nodeValue; continue; }
      if (child.nodeType !== 1) continue;
      const name = (child.localName ?? child.nodeName).toLowerCase();
      if (SKIP.has(name)) continue;
      if (BLOCK.has(name)) { flush(); walk(child); flush(); } else walk(child);
    }
  };
  walk(doc.body ?? doc.documentElement);
  flush();
  return out;
}

/** href (without fragment) -> chapter title, from the EPUB 3 nav document or the EPUB 2 NCX. */
function tocTitles(read, opfDir, manifest, spineTocId) {
  const titles = new Map();
  const add = (base, href, label) => {
    const text = label.replace(/\s+/g, ' ').trim();
    if (!href || !text) return;
    const path = resolve(base, href);
    if (!titles.has(path)) titles.set(path, text);
  };
  const nav = [...manifest.values()].find((m) => m.properties.includes('nav'));
  if (nav) {
    const bytes = read(resolve(opfDir, nav.href));
    const doc = bytes && (parseXml(strFromU8(bytes), 'application/xhtml+xml') ?? parseXml(strFromU8(bytes), 'text/html'));
    if (doc) {
      const navs = byName(doc, 'nav');
      const toc = navs.find((n) => (n.getAttribute('epub:type') ?? n.getAttributeNS?.('http://www.idpf.org/2007/ops', 'type') ?? '').includes('toc')) ?? navs[0];
      if (toc) byName(toc, 'a').forEach((a) => add(dirOf(resolve(opfDir, nav.href)), a.getAttribute('href'), a.textContent));
    }
  }
  if (!titles.size) {
    const ncx = manifest.get(spineTocId) ?? [...manifest.values()].find((m) => m.type === 'application/x-dtbncx+xml');
    const bytes = ncx && read(resolve(opfDir, ncx.href));
    const doc = bytes && parseXml(strFromU8(bytes));
    if (doc) {
      byName(doc, 'navPoint').forEach((p) => {
        const label = first(p, 'text');
        const content = first(p, 'content');
        if (label && content) add(dirOf(resolve(opfDir, ncx.href)), content.getAttribute('src'), label.textContent);
      });
    }
  }
  return titles;
}

/**
 * @param {ArrayBuffer|Uint8Array} buffer
 * @param {{ maxUnzipped?:number, maxChars?:number, onProgress?:(fraction:number)=>void }} [opts]
 * @returns {Promise<{ title:string, author:string, chapters:{ title:string, text:string }[] }>}
 */
export async function parseEpub(buffer, opts = {}) {
  const { maxUnzipped = MAX_UNZIPPED_BYTES, maxChars = MAX_CHARS, onProgress = () => {} } = opts;
  const data = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  if (data[0] !== 0x50 || data[1] !== 0x4B) throw new ImportError('notEpub');

  // First pass reads only the file list and sizes: refuse zip bombs before anything is inflated.
  const entries = [];
  try {
    unzipSync(data, { filter: (f) => { entries.push(f); return false; } });
  } catch { throw new ImportError('notEpub'); }
  if (entries.length > MAX_ENTRIES || entries.some((f) => f.originalSize > MAX_ENTRY_BYTES)) throw new ImportError('unzippedTooBig', { max: MAX_ENTRY_BYTES });
  if (entries.reduce((n, f) => n + f.originalSize, 0) > maxUnzipped) throw new ImportError('unzippedTooBig', { max: maxUnzipped });

  const names = new Map(entries.map((f) => [f.name.toLowerCase(), f.name]));
  const cache = new Map();
  /** Inflate (once) and return one file, or null when it does not exist. */
  const read = (path) => {
    const real = names.get(path.toLowerCase());
    if (!real) return null;
    if (!cache.has(real)) {
      try { cache.set(real, unzipSync(data, { filter: (f) => f.name === real })[real] ?? null); } catch { throw new ImportError('notEpub'); }
    }
    return cache.get(real);
  };

  if (names.has('meta-inf/rights.xml')) throw new ImportError('drm');
  const enc = read('META-INF/encryption.xml');
  if (enc) {
    const encDoc = parseXml(strFromU8(enc));
    const algorithms = encDoc ? byName(encDoc, 'EncryptionMethod').map((e) => e.getAttribute('Algorithm')) : [];
    if (algorithms.some((a) => !FONT_OBFUSCATION.has(a))) throw new ImportError('drm');
  }

  const container = read('META-INF/container.xml');
  const containerDoc = container && parseXml(strFromU8(container));
  const opfPath = containerDoc && first(containerDoc, 'rootfile')?.getAttribute('full-path');
  const opfBytes = opfPath && read(opfPath);
  if (!opfBytes) throw new ImportError('notEpub');
  const opf = parseXml(strFromU8(opfBytes));
  if (!opf) throw new ImportError('notEpub');
  const opfDir = dirOf(opfPath);

  const manifest = new Map();
  byName(opf, 'item').forEach((it) => manifest.set(it.getAttribute('id'), {
    href: it.getAttribute('href') ?? '', type: it.getAttribute('media-type') ?? '', properties: it.getAttribute('properties') ?? '',
  }));
  const spine = first(opf, 'spine');
  const spineItems = byName(opf, 'itemref')
    .filter((r) => r.getAttribute('linear') !== 'no')
    .map((r) => manifest.get(r.getAttribute('idref')))
    .filter((m) => m && HTML_TYPES.has(m.type));
  if (!spineItems.length) throw new ImportError('epubEmpty');

  const meta = first(opf, 'metadata');
  const title = (meta && first(meta, 'title')?.textContent.trim()) || '';
  const author = (meta && first(meta, 'creator')?.textContent.trim()) || '';
  const titles = tocTitles(read, opfDir, manifest, spine?.getAttribute('toc'));

  const chapters = [];
  let chars = 0;
  for (let i = 0; i < spineItems.length; i++) {
    const path = resolve(opfDir, spineItems[i].href);
    const bytes = read(path);
    if (bytes) {
      const text = strFromU8(bytes);
      const doc = parseXml(text, 'application/xhtml+xml') ?? parseXml(text, 'text/html') ?? new DOMParser().parseFromString(text, 'text/html');
      const paragraphs = paragraphsOf(doc);
      const body = paragraphs.join('\n\n');
      if (countWords(body) > 0) {
        chars += body.length;
        if (chars > maxChars) throw new ImportError('tooLong', { max: maxChars });
        const heading = doc.querySelector?.('h1, h2, h3')?.textContent.replace(/\s+/g, ' ').trim();
        chapters.push({ title: (titles.get(path) || heading || '').slice(0, 120) || `${chapters.length + 1}`, text: body });
      }
    }
    cache.delete(names.get(path.toLowerCase()));
    onProgress((i + 1) / spineItems.length);
    await new Promise((r) => { setTimeout(r, 0); }); // let the page breathe between chapters
  }
  if (!chapters.length) throw new ImportError('epubEmpty');
  return { title, author, chapters };
}
