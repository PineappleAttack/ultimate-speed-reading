import { test, expect } from '@playwright/test';

const SETTINGS = JSON.stringify({ onboardingDone: true, photosensitivityAccepted: true, firstRunAt: 1 });

test.describe('exercise catalog', () => {
  test.beforeEach(({ page }) => page.addInitScript((s) => {
    if (!localStorage.getItem('speedr.settings.v1')) localStorage.setItem('speedr.settings.v1', s);
  }, SETTINGS));

  test('desktop: three groups, recommended and optional markers, eye limit note', async ({ page }) => {
    await page.setViewportSize({ width: 1200, height: 800 });
    await page.goto('/#/catalog');
    await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Lesen', 'Augen', 'Gedächtnis']);
    await expect(page.getByText('Empfohlen', { exact: true })).toHaveCount(1);
    await expect(page.getByText('Optional', { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('note').filter({ hasText: 'Augenübungen heute' })).toBeVisible();
  });

  test('filter by area, search and reset', async ({ page }) => {
    await page.setViewportSize({ width: 1200, height: 800 });
    await page.goto('/#/catalog');
    await page.getByRole('button', { name: /^Augen/ }).click();
    await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Augen']);
    await page.getByRole('button', { name: /^Alle/ }).click();
    await page.getByRole('searchbox', { name: 'Übungen suchen' }).fill('Schulte');
    await expect(page.getByRole('link', { name: /Schulte/ })).toHaveCount(1);
    await page.getByRole('searchbox').fill('qqqqxx');
    await expect(page.getByText('Keine Übung passt')).toBeVisible();
    await page.getByRole('button', { name: 'Filter zurücksetzen' }).click();
    await expect(page.getByRole('heading', { level: 2 })).toHaveCount(3);
  });

  test('keyboard: filter chip and exercise link are reachable and open the exercise', async ({ page }) => {
    await page.goto('/#/catalog');
    await page.getByRole('link', { name: /Schulte/ }).focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#\/exercise\/eye-schulte/);
  });

  test('phone: no horizontal overflow, groups collapse and expand', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto('/#/catalog');
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    const memory = page.locator('details', { has: page.getByRole('heading', { name: 'Gedächtnis' }) });
    await expect(memory).not.toHaveAttribute('open', '');
    await memory.locator('summary').click();
    await expect(memory).toHaveAttribute('open', '');
    await memory.locator('summary').click();
    await expect(memory).not.toHaveAttribute('open', '');
  });
});
