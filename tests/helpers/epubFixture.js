import { zipSync, strToU8 } from 'fflate';

const xhtml = (body, title = 'x') => `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>${title}</title><style>p{color:red}</style></head><body>${body}</body></html>`;

/**
 * Build a small valid .epub in memory (EPUB 3 with a nav document, or EPUB 2 with an NCX).
 * @param {{ toc?:boolean, version?:2|3, title?:string, author?:string, chapters?:{ title:string, body:string }[], encryption?:string[], rights?:boolean, dir?:string }} [o]
 */
export function makeEpub({ version = 3, title = 'Testbuch', author = 'A. Autor', chapters, encryption, rights, dir = 'OEBPS/', toc = true } = {}) {
  const chs = chapters ?? [
    { title: 'Erstes Kapitel', body: '<h1>Erstes Kapitel</h1><p>Das ist der erste Absatz mit <em>mehreren</em> Wörtern.</p><p>Und ein zweiter Absatz folgt hier.</p>' },
    { title: 'Zweites Kapitel', body: '<h1>Zweites Kapitel</h1><p>Hier beginnt das zweite Kapitel des kleinen Buches.</p><aside><p>Fußnote soll fehlen</p></aside><script>alert(1)</script>' },
  ];
  const files = {
    mimetype: [strToU8('application/epub+zip'), { level: 0 }],
    'META-INF/container.xml': strToU8(`<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="${dir}content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`),
  };
  const items = chs.map((c, i) => `<item id="c${i}" href="text/ch${i}.xhtml" media-type="application/xhtml+xml"/>`).join('');
  const refs = chs.map((c, i) => `<itemref idref="c${i}"/>`).join('');
  files[`${dir}content.opf`] = strToU8(`<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="${version}.0" unique-identifier="id">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">x</dc:identifier><dc:title>${title}</dc:title><dc:creator>${author}</dc:creator></metadata>
<manifest>${items}${!toc ? '' : version === 3 ? '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>' : '<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>'}<item id="img" href="cover.png" media-type="image/png"/></manifest>
<spine${version === 2 ? ' toc="ncx"' : ''}>${refs}</spine></package>`);
  chs.forEach((c, i) => { files[`${dir}text/ch${i}.xhtml`] = strToU8(xhtml(c.body, c.title)); });
  if (!toc) { /* no table of contents */ } else if (version === 3) {
    const lis = chs.map((c, i) => `<li><a href="text/ch${i}.xhtml">${c.title}</a></li>`).join('');
    files[`${dir}nav.xhtml`] = strToU8(xhtml(`<nav epub:type="toc"><ol>${lis}</ol></nav>`));
  } else {
    const pts = chs.map((c, i) => `<navPoint id="n${i}" playOrder="${i + 1}"><navLabel><text>${c.title}</text></navLabel><content src="text/ch${i}.xhtml"/></navPoint>`).join('');
    files[`${dir}toc.ncx`] = strToU8(`<?xml version="1.0"?><ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><navMap>${pts}</navMap></ncx>`);
  }
  files[`${dir}cover.png`] = new Uint8Array([137, 80, 78, 71]);
  if (encryption) {
    files['META-INF/encryption.xml'] = strToU8(`<?xml version="1.0"?><encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:enc="http://www.w3.org/2001/04/xmlenc#">${encryption.map((a, i) => `<enc:EncryptedData><enc:EncryptionMethod Algorithm="${a}"/><enc:CipherData><enc:CipherReference URI="${dir}text/ch${i}.xhtml"/></enc:CipherData></enc:EncryptedData>`).join('')}</encryption>`);
  }
  if (rights) files['META-INF/rights.xml'] = strToU8('<rights/>');
  return zipSync(files);
}
