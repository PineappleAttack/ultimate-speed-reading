// After the single-file build: write the literal replacement character (U+FFFD) that a library contains
// as an escape, because hosts reject it as a possible encoding error.
import { readFileSync, writeFileSync } from 'node:fs';

const file = process.argv[2] ?? 'dist-single/index.html';
const html = readFileSync(file, 'utf8');
const fixed = html.replaceAll('�', '\\uFFFD');
writeFileSync(file, fixed);
console.log(`${file}: ${(html.length - fixed.length) * -1 / 5} replacement character(s) escaped`);
