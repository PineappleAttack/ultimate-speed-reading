import { describe, it, expect, vi } from 'vitest';
import { zipSync, strToU8 } from 'fflate';
import { parseEpub, MAX_UNZIPPED_BYTES } from '@/core/helper/epub.js';
import { buildDocument } from '@/core/helper/importText.js';
import { prepareChapters, chapterOf } from '@/core/helper/readerModel.js';
import { makeEpub } from '../helpers/epubFixture.js';

const code = async (p) => { try { await p; return null; } catch (e) { return e.code; } };

describe('parseEpub', () => {
  it('reads metadata, chapters, titles from the EPUB 3 nav and plain text only', async () => {
    const book = await parseEpub(makeEpub());
    expect(book.title).toBe('Testbuch');
    expect(book.author).toBe('A. Autor');
    expect(book.chapters.map((c) => c.title)).toEqual(['Erstes Kapitel', 'Zweites Kapitel']);
    expect(book.chapters[0].text).toBe('Erstes Kapitel\n\nDas ist der erste Absatz mit mehreren Wörtern.\n\nUnd ein zweiter Absatz folgt hier.');
    const all = book.chapters.map((c) => c.text).join(' ');
    expect(all).not.toContain('Fußnote'); // asides are left out
    expect(all).not.toContain('alert'); // scripts and styles are never text
    expect(all).not.toContain('color:red');
    expect(all).not.toContain('<');
  });

  it('reads an EPUB 2 book with an NCX and a subfolder-less package', async () => {
    const book = await parseEpub(makeEpub({ version: 2, dir: '' }));
    expect(book.chapters.map((c) => c.title)).toEqual(['Erstes Kapitel', 'Zweites Kapitel']);
  });

  it('falls back to the first heading, then to the number, when there is no table of contents', async () => {
    const zip = makeEpub({ toc: false, chapters: [{ title: 'a', body: '<h2>Überschrift</h2><p>Genug Wörter stehen hier im Absatz.</p>' }, { title: 'b', body: '<p>Nur ein Absatz ohne jede Überschrift.</p>' }] });
    const book = await parseEpub(zip);
    expect(book.chapters.map((c) => c.title)).toEqual(['Überschrift', '2']);
  });

  it('skips empty sections such as a cover page, and reports progress', async () => {
    const zip = makeEpub({ chapters: [{ title: 'Cover', body: '<img src="cover.png"/>' }, { title: 'Text', body: '<p>Ein ganz normaler Absatz mit Wörtern.</p>' }] });
    const progress = vi.fn();
    const book = await parseEpub(zip, { onProgress: progress });
    expect(book.chapters.map((c) => c.title)).toEqual(['Text']);
    expect(progress).toHaveBeenLastCalledWith(1);
  });

  it('accepts font obfuscation but refuses real DRM', async () => {
    const fonts = makeEpub({ encryption: ['http://www.idpf.org/2008/embedding'] });
    expect((await parseEpub(fonts)).chapters).toHaveLength(2);
    expect(await code(parseEpub(makeEpub({ encryption: ['http://www.w3.org/2001/04/xmlenc#aes128-cbc'] })))).toBe('drm');
    expect(await code(parseEpub(makeEpub({ rights: true })))).toBe('drm');
  });

  it('refuses files that are not an epub', async () => {
    expect(await code(parseEpub(strToU8('Das ist nur Text')))).toBe('notEpub');
    expect(await code(parseEpub(new Uint8Array([0x50, 0x4B, 1, 2, 3, 4])))).toBe('notEpub'); // starts like a zip, but broken
    expect(await code(parseEpub(zipSync({ 'hallo.txt': strToU8('x') })))).toBe('notEpub'); // a zip without a container
    expect(await code(parseEpub(zipSync({ 'META-INF/container.xml': strToU8('<container><rootfiles><rootfile full-path="x.opf"/></rootfiles></container>') })))).toBe('notEpub');
  });

  it('refuses a book without readable text', async () => {
    const zip = makeEpub({ chapters: [{ title: 'Leer', body: '<p> </p>' }] });
    expect(await code(parseEpub(zip))).toBe('epubEmpty');
  });

  it('refuses zip bombs before inflating anything', async () => {
    const bomb = zipSync({ 'big.bin': new Uint8Array(3 * 1024 * 1024) }); // compresses to a few KB
    expect(await code(parseEpub(bomb, { maxUnzipped: 1024 * 1024 }))).toBe('unzippedTooBig');
    expect(MAX_UNZIPPED_BYTES).toBe(100 * 1024 * 1024);
  });

  it('refuses a book with too much text', async () => {
    expect(await code(parseEpub(makeEpub(), { maxChars: 50 }))).toBe('tooLong');
  });
});

describe('documents with chapters', () => {
  it('builds a stored document from an epub', async () => {
    const book = await parseEpub(makeEpub());
    const doc = buildDocument({ chapters: book.chapters, title: book.title, author: book.author, source: 'epub', now: 5 });
    expect(doc).toMatchObject({ title: 'Testbuch', author: 'A. Autor', source: 'epub', lang: 'de' });
    expect(doc.chapters).toHaveLength(2);
    expect(doc.wordCount).toBe(26);
    expect(doc.chars).toBe(doc.chapters[0].text.length + doc.chapters[1].text.length);
  });

  it('starts every chapter on a new page and maps positions to chapters', () => {
    const ch = (n) => ({ text: Array.from({ length: n }, (_, i) => `wort${i}`).join(' ') });
    const m = prepareChapters([ch(30), ch(50), ch(10)]);
    expect(m.toks).toHaveLength(90);
    expect(m.chapterStarts).toEqual([0, 30, 80]);
    expect(m.pages.map((p) => p.start)).toEqual([0, 30, 80]);
    expect(chapterOf(m.chapterStarts, 0)).toBe(0);
    expect(chapterOf(m.chapterStarts, 29)).toBe(0);
    expect(chapterOf(m.chapterStarts, 30)).toBe(1);
    expect(chapterOf(m.chapterStarts, 89)).toBe(2);
  });
});
