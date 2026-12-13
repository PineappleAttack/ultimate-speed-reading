import { test, expect } from '@playwright/test';

const SETTINGS = JSON.stringify({ onboardingDone: true, photosensitivityAccepted: true, firstRunAt: 1 });

test.describe('keyboard and touch targets', () => {
  test.beforeEach(({ page }) => page.addInitScript((s) => {
    if (!localStorage.getItem('speedr.settings.v1')) localStorage.setItem('speedr.settings.v1', s);
  }, SETTINGS));

  test('exercise: Enter starts, Escape cancels the countdown, pauses and resumes', async ({ page }) => {
    await page.goto('/#/exercise/memory-digits');
    const start = page.getByRole('button', { name: 'Los geht’s' });
    await expect(start).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(start).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(start).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('timer')).toBeVisible({ timeout: 6000 });
    await page.keyboard.press('Escape');
    const resume = page.getByRole('dialog').getByRole('button', { name: 'Weiter', exact: true });
    await expect(resume).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('exercise: the abort question opens on the safe choice and Escape backs out', async ({ page }) => {
    await page.goto('/#/exercise/memory-digits');
    await expect(page.getByRole('button', { name: 'Los geht’s' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('timer')).toBeVisible({ timeout: 6000 });
    await page.getByRole('button', { name: 'Abbrechen' }).first().click();
    await expect(page.getByRole('alertdialog')).toBeVisible();
    await expect(page.getByRole('alertdialog').getByRole('button').first()).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
  });

  test('settings: the wipe question focuses Cancel, Escape returns to the button', async ({ page }) => {
    await page.goto('/#/settings');
    const wipe = page.getByRole('button', { name: 'Alle Daten löschen' });
    await wipe.click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog.getByRole('button', { name: 'Abbrechen' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(wipe).toBeFocused();
  });

  for (const route of ['/', '/statistics', '/helper']) {
    test(`no stand-alone link on ${route} is smaller than 24 px`, async ({ page }) => {
      await page.goto(`/#${route}`);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      const small = await page.evaluate(() => [...document.querySelectorAll('main p a[href]')]
        .filter((a) => a.parentElement.classList.contains('links'))
        .map((a) => a.getBoundingClientRect().height)
        .filter((h) => h < 24));
      expect(small).toEqual([]);
    });
  }
});

test.describe('onboarding keyboard', () => {
  test('Escape skips the intro like the Skip button and leaves the setup steps alone', async ({ page }) => {
    await page.goto('/#/onboarding');
    const h1 = page.getByRole('heading', { level: 1 });
    await expect(page.getByRole('button', { name: /Einführung überspringen/ })).toBeVisible();
    const first = await h1.textContent();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: /Einführung überspringen/ })).toHaveCount(0);
    await expect(h1).not.toHaveText(first);
    const wizard = await h1.textContent();
    await page.keyboard.press('Escape');
    await expect(h1).toHaveText(wizard);
    await expect(page).toHaveURL(/onboarding/);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('speedr.settings.v1') ?? '{}').onboardingDone)).toBeFalsy();
  });
});
