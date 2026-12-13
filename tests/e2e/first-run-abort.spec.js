import { test, expect } from '@playwright/test';

// First run: introduction, setup, then the baseline reading test. Cancelling it must never trap the person.
async function toReadingTest(page) {
  await page.goto('/');
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: /^(Weiter|Weiter zur Einrichtung)$/ }).click();
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Weiter' }).click();
  await page.getByRole('button', { name: 'Lesetest starten' }).click();
  await expect(page).toHaveURL(/#\/exercise\/reading-normal/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Normaler Lesetest');
}

test.describe('first-run reading test: cancelling', () => {
  test('the start button has focus, so Enter starts and Escape cancels the countdown', async ({ page }) => {
    await toReadingTest(page);
    await expect(page.getByRole('button', { name: /Los geht/ })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('.count')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: /Los geht/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Los geht/ })).toBeFocused();
  });

  test('Back on the intro of the first test leads to the home page instead of leaving the app', async ({ page }) => {
    await toReadingTest(page);
    await page.getByRole('button', { name: 'Zurück' }).click();
    await expect(page).toHaveURL(/#\/$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Heute trainieren');
  });

  test('aborting while reading works with the keyboard and keeps the focus inside the dialogs', async ({ page }) => {
    await toReadingTest(page);
    await expect(page.getByRole('button', { name: /Los geht/ })).toBeFocused();
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: 'Fertig' }).click({ timeout: 15000 });
    await page.getByRole('radio').first().click();
    await page.getByRole('button', { name: 'Abbrechen' }).first().click();
    await expect(page.getByRole('alertdialog')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Weiter üben' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    // Focus is back on the shell bar, not lost on the page body.
    await expect(page.getByRole('button', { name: 'Pause' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Pausiert' })).toBeVisible();
    await expect(page.locator('.shell__pause').getByRole('button', { name: 'Weiter' })).toBeFocused();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('alertdialog')).toBeVisible();
    await page.getByRole('button', { name: 'Ja, abbrechen' }).click();
    await expect(page).toHaveURL(/#\/$/);
  });

  test('aborting with the mouse from the running state and the pause dialog', async ({ page }) => {
    await toReadingTest(page);
    await page.getByRole('button', { name: /Los geht/ }).click();
    await page.getByRole('button', { name: 'Abbrechen' }).first().click();
    await page.getByRole('button', { name: 'Weiter üben' }).click();
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await page.getByRole('button', { name: 'Abbrechen' }).first().click();
    await page.getByRole('button', { name: 'Ja, abbrechen' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Heute trainieren');
  });
});
