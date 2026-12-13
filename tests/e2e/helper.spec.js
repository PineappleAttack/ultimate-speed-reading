import { test, expect } from '@playwright/test';
import { makeEpub } from '../helpers/epubFixture.js';
import { makePdf } from '../helpers/pdfFixture.js';

const SETTINGS = JSON.stringify({ onboardingDone: true, photosensitivityAccepted: true, firstRunAt: 1, helperRamp: false, helperNoteSeen: true });
const TEXT = Array.from({ length: 40 }, (_, i) => `Satz ${i} handelt von einem kleinen Test mit genug Wörtern.`).join(' ');

test.describe('Lesehelfer', () => {
  test.beforeEach(({ page }) => page.addInitScript((s) => {
    if (!localStorage.getItem('speedr.settings.v1')) localStorage.setItem('speedr.settings.v1', s);
  }, SETTINGS));

  test('paste a text, read it, leave and continue where you stopped', async ({ page }) => {
    const external = [];
    page.on('request', (r) => { if (!r.url().startsWith('http://localhost')) external.push(r.url()); });
    await page.goto('/#/helper');
    await page.getByLabel('Titel (optional)').fill('Mein Testtext');
    await page.getByLabel('Text einfügen').fill(TEXT);
    await page.getByRole('button', { name: 'Speichern und lesen' }).click();
    await expect(page.getByRole('heading', { name: 'Mein Testtext' })).toBeVisible();

    await page.getByRole('radio', { name: 'Wortgruppen' }).click();
    await page.getByRole('button', { name: 'Start' }).click();
    await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
    await page.waitForTimeout(2500);
    await page.getByRole('button', { name: 'Pause' }).click();
    await page.getByRole('button', { name: 'Beenden' }).click();

    await expect(page.getByRole('heading', { name: 'Meine Texte' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Mein Testtext' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Meine Texte' }).getByRole('link', { name: 'Weiterlesen' })).toBeVisible();
    await page.getByRole('region', { name: 'Meine Texte' }).getByRole('link', { name: 'Weiterlesen' }).click();
    // The mode is remembered, and the position is not at the start any more.
    await expect(page.getByRole('radio', { name: 'Wortgruppen' })).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByRole('status').filter({ hasText: '%' }).first()).not.toHaveText('0 %');
    expect(external).toEqual([]);
  });

  test('every mode works on the same text, and the pacer bar sits on a line', async ({ page }) => {
    await page.goto('/#/helper');
    await page.getByLabel('Text einfügen').fill(TEXT);
    await page.getByRole('button', { name: 'Speichern und lesen' }).click();
    for (const name of ['Normal', 'Einzelwort', 'Wortgruppen', 'Zeilenführer', 'Markierung', 'Spalte']) {
      await page.getByRole('radio', { name }).click();
      await expect(page.getByRole('radio', { name })).toHaveAttribute('aria-checked', 'true');
    }
    await page.getByRole('radio', { name: 'Zeilenführer' }).click();
    await page.getByRole('button', { name: 'Start' }).click();
    await page.waitForTimeout(1500);
    const bar = page.locator('.helper__bar');
    await expect(bar).toBeVisible();
    const box = await bar.boundingBox();
    expect(box.height).toBeGreaterThan(10);
    await page.keyboard.press('Space');
    await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
    await page.getByRole('radio', { name: 'Markierung' }).click();
    await expect(page.locator('.hl').first()).toBeVisible();
  });

  test('a loaded .txt file works and the texts are deleted again', async ({ page }) => {
    await page.goto('/#/helper');
    await page.locator('input[type=file]').setInputFiles({ name: 'notiz.txt', mimeType: 'text/plain', buffer: Buffer.from(TEXT, 'utf8') });
    await expect(page.getByText('notiz.txt')).toBeVisible();
    await page.getByRole('button', { name: 'Speichern und lesen' }).click();
    await expect(page.getByRole('heading', { name: 'notiz' })).toBeVisible();
    await page.getByRole('button', { name: 'Beenden' }).click();
    await page.reload();
    await expect(page.getByText('notiz')).toBeVisible();
    await page.goto('/#/settings');
    await page.getByRole('button', { name: 'Alle eigenen Texte löschen' }).click();
    await page.goto('/#/helper');
    await expect(page.getByText('Noch keine Texte')).toBeVisible();
  });

  test('loads an .epub, offers chapters and reads without any network request', async ({ page }) => {
    const external = [];
    page.on('request', (r) => { if (!r.url().startsWith('http://localhost')) external.push(r.url()); });
    await page.goto('/#/helper');
    await page.locator('input[type=file]').setInputFiles({ name: 'buch.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(makeEpub()) });
    await expect(page.getByText('E-Book mit 2 Kapiteln')).toBeVisible();
    await page.getByRole('button', { name: 'Speichern und lesen' }).click();
    await expect(page.getByRole('heading', { name: 'Testbuch' })).toBeVisible();
    await page.getByRole('radio', { name: 'Normal' }).click();
    await page.getByLabel('Kapitel').selectOption({ label: 'Zweites Kapitel' });
    await expect(page.getByText('Hier beginnt das zweite Kapitel')).toBeVisible();
    await expect(page.getByText('Das ist der erste Absatz')).toHaveCount(0);
    expect(external).toEqual([]);
  });

  test('loads a .pdf (pdf.js under the page CSP) and a saved web page without any network request', async ({ page }) => {
    const external = [];
    const problems = [];
    page.on('request', (r) => { if (!r.url().startsWith('http://localhost')) external.push(r.url()); });
    page.on('console', (m) => { if (/content security policy|refused to/i.test(m.text())) problems.push(m.text()); });
    await page.goto('/#/helper');
    await page.locator('input[type=file]').setInputFiles({ name: 'buch.pdf', mimeType: 'application/pdf', buffer: Buffer.from(makePdf(['Dies ist der Text auf der ersten Seite des PDFs.'])) });
    await expect(page.getByText('PDF mit 1 Seiten')).toBeVisible();
    await page.getByRole('button', { name: 'Datei entfernen' }).click();
    const html = '<html><head><title>Webseite</title></head><body><nav>Menü</nav><article><p>Der Haupttext der gespeicherten Webseite steht hier.</p></article></body></html>';
    await page.locator('input[type=file]').setInputFiles({ name: 'seite.html', mimeType: 'text/html', buffer: Buffer.from(html) });
    await expect(page.getByText('Gespeicherte Webseite.')).toBeVisible();
    expect(problems).toEqual([]);
    expect(external).toEqual([]);
  });

  test('reads a .pdf in a background worker, shows progress and can be cancelled', async ({ page }) => {
    const problems = [];
    const workers = [];
    page.on('console', (m) => { if (/content security policy|refused to/i.test(m.text())) problems.push(m.text()); });
    page.on('worker', (w) => workers.push(w.url()));
    await page.goto('/#/helper');
    const pages = Array.from({ length: 300 }, (_, i) => `Seite ${i} mit genug Text, damit das Lesen etwas dauert.`);
    const input = page.locator('input[type=file]');
    await input.setInputFiles({ name: 'gross.pdf', mimeType: 'application/pdf', buffer: Buffer.from(makePdf(pages)) });
    await page.getByRole('button', { name: 'Abbrechen' }).click();
    await expect(page.getByText(/PDF wird gelesen/)).toHaveCount(0);
    await expect(page.getByText('PDF mit 300 Seiten')).toHaveCount(0);
    await input.setInputFiles({ name: 'gross.pdf', mimeType: 'application/pdf', buffer: Buffer.from(makePdf(pages)) });
    await expect(page.getByText('PDF mit 300 Seiten')).toBeVisible();
    expect(workers.some((u) => /pdf-job-/.test(u))).toBe(true);
    expect(problems).toEqual([]);
  });

  const LONG = Array.from({ length: 400 }, (_, i) => `Satz ${i} handelt von einem kleinen Test mit genug Wörtern.`).join(' ');

  for (const [label, size] of [['desktop', { width: 1280, height: 800 }], ['phone', { width: 390, height: 780 }]]) {
    test(`the exit button stays visible while scrolling long texts (${label}, all modes and themes)`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto('/#/helper');
      await page.getByLabel('Text einfügen').fill(LONG);
      await page.getByRole('button', { name: 'Speichern und lesen' }).click();
      const exit = page.getByRole('button', { name: 'Beenden' });
      const inView = async () => {
        const b = await exit.boundingBox();
        expect(b).not.toBeNull();
        expect(b.y).toBeGreaterThanOrEqual(0);
        expect(b.y + b.height).toBeLessThanOrEqual(size.height);
      };
      for (const theme of ['light', 'dark', 'sepia', 'contrast']) {
        await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
        for (const name of ['Normal', 'Einzelwort', 'Wortgruppen', 'Zeilenführer', 'Markierung', 'Spalte']) {
          await page.getByRole('radio', { name }).click();
          await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
          await expect(exit).toBeVisible();
          await inView();
        }
      }
    });
  }

  test('exiting from far down keeps the position', async ({ page }) => {
    await page.goto('/#/helper');
    await page.getByLabel('Text einfügen').fill(LONG);
    await page.getByRole('button', { name: 'Speichern und lesen' }).click();
    await page.getByRole('radio', { name: 'Markierung' }).click();
    for (let i = 0; i < 40; i++) await page.keyboard.press(']');
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.getByRole('button', { name: 'Beenden' }).click();
    await expect(page.getByRole('heading', { name: 'Meine Texte' })).toBeVisible();
    await page.getByRole('region', { name: 'Meine Texte' }).getByRole('link', { name: 'Weiterlesen' }).click();
    await expect(page.getByRole('status').filter({ hasText: '%' }).first()).not.toHaveText('0 %');
  });

  test('keeps working when the network drops', async ({ page, context }) => {
    await page.goto('/#/helper');
    await page.getByLabel('Text einfügen').fill(TEXT);
    await page.getByRole('button', { name: 'Speichern und lesen' }).click();
    await expect(page.getByRole('button', { name: 'Beenden' })).toBeVisible();
    await page.getByRole('button', { name: 'Beenden' }).click();
    await context.setOffline(true);
    await page.getByRole('link', { name: 'Lesen' }).first().click();
    await expect(page.getByRole('radio', { name: 'Einzelwort' })).toBeVisible();
  });
});
