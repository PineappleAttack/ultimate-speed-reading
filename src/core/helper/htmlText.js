/**
 * Plain text out of an HTML or XHTML document: one string per paragraph, no markup.
 * Used by the epub and the saved-web-page import. The markup is only ever read through DOMParser
 * (which runs no scripts and loads nothing) and never put into the page.
 */
import { ImportError } from '@/core/helper/importText.js';

const BLOCK = new Set(['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'blockquote', 'pre', 'tr', 'dt', 'dd', 'figcaption', 'caption', 'section', 'article', 'header', 'footer', 'ul', 'ol', 'table', 'hr', 'br']);
const SKIP = new Set(['script', 'style', 'nav', 'svg', 'math', 'head', 'img', 'audio', 'video', 'aside', 'rt', 'rp']);
/** A web page has more furniture than a book: forms, buttons, embedded content, footers. */
const PAGE_SKIP = new Set([...SKIP, 'footer', 'form', 'button', 'select', 'textarea', 'noscript', 'template', 'iframe', 'canvas', 'object', 'embed', 'dialog', 'menu']);

/** Plain text of an XHTML document: one string per paragraph, no markup. */
export function paragraphsOf(doc, skip = SKIP) {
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
      if (skip.has(name)) continue;
      if (BLOCK.has(name)) { flush(); walk(child); flush(); } else walk(child);
    }
  };
  walk(doc.body ?? doc.documentElement);
  flush();
  return out;
}

/**
 * Read a saved web page. Navigation, headers, footers, forms and similar page furniture are
 * skipped, and the main content (article/main) is preferred when the page has one.
 * @param {string} html
 * @returns {{ title:string, text:string }}
 */
export function parseHtmlPage(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const title = (doc.querySelector('meta[property="og:title"]')?.getAttribute('content') || doc.title || doc.querySelector('h1')?.textContent || '').replace(/\s+/g, ' ').trim();
  const root = doc.querySelector('article') ?? doc.querySelector('main, [role="main"]') ?? doc.body;
  const paragraphs = root ? paragraphsOf({ body: root }, PAGE_SKIP) : [];
  if (!paragraphs.length) throw new ImportError('htmlEmpty');
  return { title, text: paragraphs.join('\n\n') };
}
