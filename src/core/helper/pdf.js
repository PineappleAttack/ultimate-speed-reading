/**
 * Read a .pdf completely in the browser. Nothing is uploaded and no PDF content is put into
 * the page: only plain text is taken out. Loaded lazily, so pdf.js is not part of the main bundle.
 *
 * The page normally calls this inside a background Web Worker (`pdfWorker.js`, started by
 * `pdfClient.js`), so large PDFs do not freeze the page. pdf.js itself does not start a second,
 * nested worker: its worker code is imported into the thread that runs `parsePdf` (no blob:
 * workers are needed, the CSP stays strict). Without a Worker (single-file build) this runs on
 * the main thread and yields to the page between pages. Scripts inside a PDF are never run
 * (scripting is not enabled) and eval is off.
 */
import { ImportError, MAX_CHARS } from '@/core/helper/importText.js';

export const MAX_PAGES = 2000;
/** Lines further apart than this many line heights start a new paragraph. */
const PARAGRAPH_GAP = 1.6;

/**
 * Turn the text items of one page into lines of text with blank lines between paragraphs.
 * Items are what pdf.js `getTextContent()` returns: `{ str, transform:[a,b,c,d,x,y], height, hasEOL }`.
 * @param {{ str:string, transform:number[], height?:number, hasEOL?:boolean }[]} items
 * @returns {string}
 */
export function pageText(items) {
  let out = '';
  let lastY = null;
  let lastH = 0;
  let line = '';
  const endLine = () => { out += `${line.replace(/\s+$/, '')}\n`; line = ''; };
  for (const it of items) {
    if (typeof it.str !== 'string') continue;
    const y = it.transform?.[5] ?? 0;
    const h = it.height || lastH || 10;
    if (lastY !== null && Math.abs(y - lastY) > h * 0.5 && line) {
      endLine();
      if (Math.abs(y - lastY) > Math.max(h, lastH) * PARAGRAPH_GAP) out += '\n';
    }
    line += it.str;
    if (it.str) { lastY = y; lastH = h; }
    if (it.hasEOL) { if (line) endLine(); lastY = null; }
  }
  if (line) endLine();
  // A line that only holds a page number is not text worth reading.
  return out.replace(/^\s*(?:Seite |Page |- )?\d{1,4}(?: -)?\s*$/gim, '');
}

/**
 * @param {ArrayBuffer|Uint8Array} buffer
 * @param {{ maxPages?:number, maxChars?:number, onProgress?:(fraction:number)=>void, loader?:()=>Promise<any> }} [opts]
 *   `loader` replaces the pdf.js import (used by the unit tests).
 * @returns {Promise<{ title:string, author:string, text:string, pages:number }>}
 */
export async function parsePdf(buffer, opts = {}) {
  const { maxPages = MAX_PAGES, maxChars = MAX_CHARS, onProgress = () => {}, loader } = opts;
  const data = new Uint8Array(buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer));
  // "%PDF-" may be preceded by a little junk, the spec allows it within the first 1024 bytes.
  const head = new TextDecoder('latin1').decode(data.subarray(0, 1024));
  if (!head.includes('%PDF-')) throw new ImportError('notPdf');

  const pdfjs = loader ? await loader() : await loadPdfjs();
  let pdf;
  try {
    pdf = await pdfjs.getDocument({
      data,
      isEvalSupported: false, // no code generated at runtime (CSP, and the pdf.js font-eval class of bugs)
      enableXfa: false,
      useSystemFonts: false,
      disableFontFace: true,
      stopAtErrors: false,
    }).promise;
  } catch (e) {
    if (e?.name === 'PasswordException') throw new ImportError('pdfPassword');
    throw new ImportError('notPdf');
  }
  try {
    if (pdf.numPages > maxPages) throw new ImportError('pdfTooManyPages', { max: maxPages });
    const parts = [];
    let chars = 0;
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const text = pageText(content.items);
      page.cleanup?.();
      if (text.trim()) {
        parts.push(text);
        chars += text.length;
        if (chars > maxChars * 1.2) throw new ImportError('tooLong', { max: maxChars });
      }
      onProgress(i / pdf.numPages);
      await new Promise((r) => { setTimeout(r, 0); });
    }
    if (!parts.length) throw new ImportError('pdfEmpty'); // typically a scan: pictures of text, no text
    let meta = {};
    try { meta = (await pdf.getMetadata())?.info ?? {}; } catch { /* metadata is optional */ }
    const clean = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 120) : '');
    return { title: clean(meta.Title), author: clean(meta.Author), text: parts.join('\n'), pages: pdf.numPages };
  } finally {
    pdf.destroy?.();
  }
}

/** Load pdf.js and run its worker code in the current thread (see the note at the top). */
async function loadPdfjs() {
  const [lib, worker] = await Promise.all([import('pdfjs-dist/legacy/build/pdf.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.mjs')]);
  globalThis.pdfjsWorker = worker;
  return lib;
}
