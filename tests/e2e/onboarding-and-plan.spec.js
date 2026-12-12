import { test, expect } from '@playwright/test';

test.describe('first run to training plan', () => {
  test('onboarding, reading test, plan suggestion, first session step', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Was ist diese App?');
    for (let i = 0; i < 4; i++) await page.getByRole('button', { name: /^(Weiter|Weiter zur Einrichtung)$/ }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Schneller lesen, ohne den Faden zu verlieren');
    for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Weiter' }).click();
    await page.getByRole('button', { name: 'Lesetest starten' }).click();
    await page.getByRole('button', { name: 'Los geht' }).click();
    await page.getByRole('button', { name: 'Fertig' }).click({ timeout: 15000 });

    for (let i = 0; i < 8; i++) {
      await page.getByRole('radio').first().click();
      await page.getByRole('button', { name: i < 7 ? 'Nächste Frage' : 'Auswerten' }).click();
    }
    await expect(page.locator('.suggest')).toBeVisible();
    await page.locator('.suggest__go').click();
    await expect(page.getByText('Trainingsplan').first()).toBeVisible();

    await page.getByRole('button', { name: 'Plan starten' }).first().click();
    await expect(page.getByText('Schritt 1 von')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('introduction can be skipped and goes back from the setup', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Einführung überspringen' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Schneller lesen, ohne den Faden zu verlieren');
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await page.getByRole('button', { name: 'Zurück' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Wie es jetzt weitergeht');
  });

  test('heading gets focus and page title is set after navigation', async ({ page }) => {
    await page.goto('/#/about');
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await expect(page).toHaveTitle(/Über die App/);
  });
});
