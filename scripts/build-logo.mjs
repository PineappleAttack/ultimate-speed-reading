// Builds every logo asset from the concept definitions below: the SVG concepts in docs/logo/,
// the preview sheet, and the favicon / PWA PNGs in public/. Run: node scripts/build-logo.mjs
// The in-app header mark (src/components/layout/AppLogo.vue) is the same shape, themed with tokens.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('..', import.meta.url));
const SUN = '#ffd43b';
const NAVY = '#1d2433';
export const RECOMMENDED = 'b';

const PALETTES = {
  light: { tile: '#0f9b88', edge: NAVY, fg: '#ffffff', page: '#f5f7fa' },
  dark: { tile: '#4fd1b8', edge: '#e8ecf4', fg: '#06231d', page: '#121620' },
};

// Inner artwork on the 64x64 grid. fg = shapes drawn in the tile's "paper" colour.
const ART = {
  // A: an eye whose iris carries a forward chevron. Eye training + speed in one glance.
  a: (p) => `<path d="M6 32C16 18 48 18 58 32C48 46 16 46 6 32Z" fill="${p.fg}"/>`
    + `<circle cx="35" cy="32" r="11" fill="${SUN}" stroke="${NAVY}" stroke-width="3"/>`
    + `<path d="M31.5 26l7 6-7 6" fill="none" stroke="${NAVY}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`,
  // B: lines of text with one highlighted chunk that is being read ahead, arrow shows direction.
  b: (p) => `<path d="M12 18h28M12 46h20" fill="none" stroke="${p.fg}" stroke-width="5" stroke-linecap="round"/>`
    + `<rect x="9" y="25" width="36" height="14" rx="7" fill="${SUN}" stroke="${NAVY}" stroke-width="2.5"/>`
    + `<path d="M49 26l7 6-7 6" fill="none" stroke="${p.fg}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`,
  // C: an open book (a roof of two pages) under a bright focus point, like a rising idea.
  c: (p) => `<path d="M8 28l22 6v20L8 48zM56 28l-22 6v20l22-6z" fill="${p.fg}" stroke="${p.fg}" stroke-width="2" stroke-linejoin="round"/>`
    + `<circle cx="32" cy="17" r="8" fill="${SUN}" stroke="${NAVY}" stroke-width="2.5"/>`,
};

const svg = (id, mode = 'light', { bleed = false } = {}) => {
  const p = PALETTES[mode];
  const tile = bleed
    ? `<rect width="64" height="64" fill="${p.tile}"/>`
    : `<rect x="2" y="2" width="60" height="60" rx="15" fill="${p.tile}" stroke="${p.edge}" stroke-width="2"/>`;
  const art = bleed ? `<g transform="translate(6.4 6.4) scale(.8)">${ART[id](p)}</g>` : ART[id](p);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${tile}${art}</svg>`;
};

const write = (rel, data) => { mkdirSync(new URL(`../${rel}`, import.meta.url).pathname.replace(/[^/]+$/, ''), { recursive: true }); writeFileSync(root + rel, data); };

const browser = await chromium.launch();
const page = await browser.newPage();
async function png(markup, size, dsf = 1) {
  await page.setViewportSize({ width: size, height: size });
  await page.evaluate(() => {});
  await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${markup}`);
  const ctx = page; // eslint-disable-line
  return page.screenshot({ omitBackground: true, scale: 'css', clip: { x: 0, y: 0, width: size, height: size }, type: 'png' }).then((b) => { void dsf; return b; });
}

// 1. Concept SVGs for docs/logo and the live icon.
const names = { a: 'a-focus-eye', b: 'b-reading-chunk', c: 'c-open-book' };
for (const id of Object.keys(ART)) {
  write(`docs/logo/concept-${names[id]}.svg`, svg(id) + '\n');
  write(`docs/logo/concept-${names[id]}-dark.svg`, svg(id, 'dark') + '\n');
}
write('public/icon.svg', svg(RECOMMENDED) + '\n');

// 2. PWA + favicon PNGs.
for (const [file, size, opts] of [
  ['public/icon-192.png', 192, {}], ['public/icon-512.png', 512, {}],
  ['public/icon-maskable-512.png', 512, { bleed: true }], ['public/apple-touch-icon.png', 180, { bleed: true }],
  ['public/favicon-32.png', 32, {}], ['public/favicon-16.png', 16, {}],
]) write(file, await png(svg(RECOMMENDED, 'light', opts), size));

// 3. Preview sheet: every concept in light, dark, and small (64/32/16 px, 16 px also enlarged 8x).
const zoom = {};
for (const id of Object.keys(ART)) for (const mode of ['light', 'dark']) {
  zoom[`${id}${mode}`] = `data:image/png;base64,${(await png(svg(id, mode), 16)).toString('base64')}`;
}
const cell = (id, mode) => {
  const p = PALETTES[mode];
  const txt = mode === 'light' ? NAVY : '#e8ecf4';
  return `<div class="cell" style="background:${p.page};color:${txt}">
    <div class="big">${svg(id, mode)}</div>
    <div class="row">${[48, 32, 16].map((s) => `<span style="width:${s}px;height:${s}px">${svg(id, mode)}</span>`).join('')}
      <img class="zoom" src="${zoom[id + mode]}" alt=""></div>
    <div class="lbl">${mode} · 64 / 48 / 32 / 16 px · 16 px ×8</div></div>`;
};
const sheet = `<style>
body{margin:0;padding:28px;background:#fff;font:14px/1.4 system-ui,sans-serif;color:${NAVY};width:1100px}
h1{font-size:22px;margin:0 0 4px}p{margin:0 0 18px;color:#4a5468}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
.col h2{font-size:16px;margin:0 0 8px}.col h2 b{background:${SUN};padding:1px 8px;border-radius:99px;font-size:12px;margin-left:6px}
.cell{border:1px solid #d9dfe8;border-radius:14px;padding:16px;margin-bottom:12px}
.big svg{width:150px;height:150px;display:block;margin:0 auto 12px}
.row{display:flex;align-items:center;gap:12px;justify-content:center}.row span{display:block}.row svg{width:100%;height:100%;display:block}
.zoom{width:128px;height:128px;image-rendering:pixelated;margin-left:10px;border-radius:4px}
.lbl{text-align:center;font-size:11px;opacity:.7;margin-top:10px}
</style>
<h1>Ultimate Speed Reading: logo concepts</h1><p>Three concepts, each in light and dark, plus favicon sizes. Recommended: B.</p>
<div class="grid">${Object.keys(ART).map((id) => `<div class="col"><h2>${id.toUpperCase()} · ${names[id].slice(2).replace(/-/g, ' ')}${id === RECOMMENDED ? '<b>recommended</b>' : ''}</h2>${cell(id, 'light')}${cell(id, 'dark')}</div>`).join('')}</div>`;
const ctx2 = await browser.newContext({ deviceScaleFactor: 2, viewport: { width: 1156, height: 900 } });
const p2 = await ctx2.newPage();
await p2.setContent(sheet);
await p2.screenshot({ path: `${root}docs/logo/preview.png`, fullPage: true });
await browser.close();
console.log('logo assets written');
