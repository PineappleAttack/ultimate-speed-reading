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

  test('language switch works in the introduction and the setup and is saved', async ({ page }) => {
    await page.goto('/');
    const group = page.getByRole('group', { name: 'Sprache / Language' });
    await expect(group.getByRole('button', { name: 'Deutsch' })).toHaveAttribute('aria-pressed', 'true');
    await group.getByRole('button', { name: 'English' }).click();
    await expect(group.getByRole('button', { name: 'English' })).toBeFocused();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('What is this app?');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await page.getByRole('button', { name: 'Skip introduction' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^(?!Schneller)/);
    await expect(group).toBeVisible();
    await group.getByRole('button', { name: 'Deutsch' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Schneller lesen, ohne den Faden zu verlieren');
    await page.getByRole('button', { name: 'Weiter' }).click();
    await page.getByRole('button', { name: 'Weiter' }).click();
    await page.getByRole('button', { name: 'Weiter' }).click();
    await page.getByRole('button', { name: 'Lesetest starten' }).click();
    // Finishing the setup is async (it awaits the storage permission), so wait for it before reading.
    await expect(page).toHaveURL(/#\/exercise\/reading-normal/);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('speedr.settings.v1')));
    expect(saved.language).toBe('de');
    expect(saved.onboardingDone).toBe(true);
  });

  test('first run follows an English browser', async ({ browser }) => {
    const ctx = await browser.newContext({ locale: 'en-US' });
    const page = await ctx.newPage();
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('What is this app?');
    await ctx.close();
  });

  test('heading gets focus and page title is set after navigation', async ({ page }) => {
    await page.goto('/#/about');
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await expect(page).toHaveTitle(/Über die App/);
  });
});
