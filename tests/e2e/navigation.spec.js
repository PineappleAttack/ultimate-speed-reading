import { test, expect } from '@playwright/test';

const SETTINGS = JSON.stringify({ onboardingDone: true, photosensitivityAccepted: true, firstRunAt: 1 });

test.describe('navigation', () => {
  test.beforeEach(({ page }) => page.addInitScript((s) => {
    if (!localStorage.getItem('speedr.settings.v1')) localStorage.setItem('speedr.settings.v1', s);
  }, SETTINGS));

  test('logo sits top right and links home', async ({ page }) => {
    await page.goto('/#/catalog');
    const logo = page.getByRole('link', { name: /zur Startseite/ });
    await expect(logo).toBeVisible();
    const box = await logo.boundingBox();
    const vw = page.viewportSize().width;
    expect(box.x + box.width).toBeGreaterThan(vw / 2 + 200);
    expect(box.y).toBeLessThan(80);
    await logo.click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Heute trainieren');
  });

  test('old dashboard route lands on the home page', async ({ page }) => {
    await page.goto('/#/dashboard');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Heute trainieren');
  });

  test('desktop: one row, current page marked', async ({ page }) => {
    await page.setViewportSize({ width: 1100, height: 700 });
    await page.goto('/#/plan');
    const nav = page.getByRole('navigation', { name: 'Hauptnavigation' });
    const links = nav.getByRole('link');
    await expect(links).toHaveCount(5);
    const ys = await links.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().y)));
    expect(new Set(ys).size).toBe(1);
    await expect(nav.getByRole('link', { name: 'Plan' })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('link', { name: 'Einstellungen' })).toBeVisible();
  });

  test('phone: bottom tab bar, no wrapping, reachable by tap', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto('/#/');
    const nav = page.getByRole('navigation', { name: 'Hauptnavigation' });
    const box = await nav.boundingBox();
    expect(box.y + box.height).toBeGreaterThan(639);
    expect(box.height).toBeLessThan(80);
    const sizes = await nav.getByRole('link').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
    expect(sizes.every((h) => h >= 44)).toBe(true);
    await nav.getByRole('link', { name: 'Übungen' }).tap().catch(() => nav.getByRole('link', { name: 'Übungen' }).click());
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    expect(overflow).toBe(false);
  });

  test('aborting an exercise asks first', async ({ page }) => {
    await page.goto('/#/exercise/eye-schulte');
    await page.getByRole('button', { name: 'Los geht' }).click();
    await page.getByRole('button', { name: 'Abbrechen' }).click({ timeout: 15000 });
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Weiter üben' }).click();
    await expect(dialog).toHaveCount(0);
    await page.getByRole('button', { name: 'Abbrechen' }).click();
    await page.getByRole('button', { name: 'Ja, abbrechen' }).click();
    await expect(page).toHaveURL(/#\/$/);
  });
});
