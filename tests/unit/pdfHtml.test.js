import { describe, it, expect } from 'vitest';
import { pageText, parsePdf } from '@/core/helper/pdf.js';
import { parseHtmlPage } from '@/core/helper/htmlText.js';
import { buildDocument } from '@/core/helper/importText.js';
import { makePdf } from '../helpers/pdfFixture.js';

const code = async (p) => { try { await p; return null; } catch (e) { return e.code ?? e.message; } };
const item = (str, y, extra = {}) => ({ str, transform: [1, 0, 0, 1, 0, y], height: 12, ...extra });

describe('pageText', () => {
  it('joins items on one line, breaks lines and paragraphs by distance', () => {
    const t = pageText([item('Hallo ', 700), item('Welt', 700), item('zweite Zeile', 686), item('Neuer Absatz', 640)]);
    expect(t).toBe('Hallo Welt\nzweite Zeile\n\nNeuer Absatz\n');
  });
  it('honours hasEOL and drops lines that are only page numbers', () => {
    const t = pageText([item('Eins', 700, { hasEOL: true }), item('Zwei', 700), item('12', 40), item('Seite 3', 20)]);
    expect(t.trim()).toBe('Eins\nZwei');
  });
});

describe('parsePdf', () => {
  it('reads text from a real PDF with pdf.js, page by page', async () => {
    const progress = [];
    const r = await parsePdf(makePdf(['Erste Seite hat genug Wörter hier.', 'Zweite Seite folgt direkt danach.']), { onProgress: (x) => progress.push(x) });
    expect(r.pages).toBe(2);
    expect(r.text).toContain('Erste Seite hat genug');
    expect(r.text).toContain('Zweite Seite folgt');
    expect(progress.at(-1)).toBe(1);
    const doc = buildDocument({ text: r.text, source: 'pdf', fileName: 'x.pdf' });
    expect(doc.source).toBe('pdf');
  });
  it('rejects non-PDFs, password-protected, empty and too long files', async () => {
    expect(await code(parsePdf(new TextEncoder().encode('hello world')))).toBe('notPdf');
    const loader = (impl) => async () => ({ getDocument: impl });
    const pwd = loader(() => ({ promise: Promise.reject(Object.assign(new Error('x'), { name: 'PasswordException' })) }));
    expect(await code(parsePdf(makePdf(), { loader: pwd }))).toBe('pdfPassword');
    const broken = loader(() => ({ promise: Promise.reject(new Error('bad')) }));
    expect(await code(parsePdf(makePdf(), { loader: broken }))).toBe('notPdf');
    expect(await code(parsePdf(makePdf(['']), {}))).toBe('pdfEmpty');
    expect(await code(parsePdf(makePdf(['a', 'b', 'c']), { maxPages: 2 }))).toBe('pdfTooManyPages');
    expect(await code(parsePdf(makePdf(['Wort '.repeat(40)]), { maxChars: 50 }))).toBe('tooLong');
  });
});

describe('parseHtmlPage', () => {
  const page = `<html><head><title>Mein Artikel</title><script>alert(1)</script></head><body>
    <nav><a href="/">Start</a></nav>
    <article><h1>Überschrift</h1><p>Der erste Absatz mit <b>fettem</b> Text.</p><p>Der zweite Absatz.</p>
    <form><button>Absenden</button></form><footer>Impressum</footer></article></body></html>`;
  it('takes the main content as plain text only', () => {
    const r = parseHtmlPage(page);
    expect(r.title).toBe('Mein Artikel');
    expect(r.text).toBe('Überschrift\n\nDer erste Absatz mit fettem Text.\n\nDer zweite Absatz.');
    expect(r.text).not.toMatch(/alert|Start|Absenden|Impressum|</);
  });
  it('falls back to the body and rejects pages without text', () => {
    expect(parseHtmlPage('<body><p>Nur ein Absatz ohne article.</p></body>').text).toBe('Nur ein Absatz ohne article.');
    expect(() => parseHtmlPage('<body><script>x</script></body>')).toThrow(expect.objectContaining({ code: 'htmlEmpty' }));
  });
});
