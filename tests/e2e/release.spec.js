import { test, expect } from '@playwright/test';

const SETTINGS = JSON.stringify({ onboardingDone: true, photosensitivityAccepted: true, firstRunAt: 1 });
const skipOnboarding = (page) => page.addInitScript((s) => {
  if (!localStorage.getItem('speedr.settings.v1')) localStorage.setItem('speedr.settings.v1', s);
}, SETTINGS);

/** Run M8 to a saved result as fast as possible. */
async function finishStoryExercise(page) {
  await page.goto('/#/exercise/memory-story');
  await page.getByRole('button', { name: 'Los geht' }).click();
  await page.getByRole('button', { name: 'Fertig gelesen' }).click({ timeout: 10000 });
  for (let i = 0; i < 5; i++) {
    await page.getByRole('radio').first().click();
    await page.getByRole('button', { name: i < 4 ? 'Nächste Frage' : 'Auswerten' }).click();
  }
  await expect(page.getByText('Richtige Antworten')).toBeVisible();
}

test.describe('release checks', () => {
  test.beforeEach(({ page }) => skipOnboarding(page));

  test('settings survive a reload', async ({ page }) => {
    await page.goto('/#/settings');
    await page.getByLabel('Farbschema').selectOption('dark');
    await page.getByLabel('Bewegung').selectOption('reduce');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduce');
  });

  test('a result survives a reload and shows up in the statistics', async ({ page }) => {
    await finishStoryExercise(page);
    await page.reload();
    await page.goto('/#/statistics');
    await expect(page.locator('main li', { hasText: 'Geschichte mit Details' })).toHaveCount(1);
  });

  test('export, wipe and import restores the results', async ({ page }, info) => {
    await finishStoryExercise(page);
    await page.goto('/#/settings');
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Daten exportieren' }).click(),
    ]);
    const file = info.outputPath('backup.json');
    await download.saveAs(file);

    await page.getByRole('button', { name: 'Alle Daten löschen' }).click();
    await page.getByRole('button', { name: 'Endgültig löschen' }).click();

    await page.locator('input[type=file]').setInputFiles(file);
    await expect(page.getByText(/Die Datei enthält 1 Ergebnisse/)).toBeVisible();
    await page.getByRole('button', { name: 'Importieren', exact: true }).click();
    await expect(page.getByText(/Die Datei enthält/)).toHaveCount(0); // import finished
    // Wiping also resets the settings, so the app would start at onboarding: skip it again.
    await page.evaluate((s) => localStorage.setItem('speedr.settings.v1', s), SETTINGS);
    await page.reload();
    await page.goto('/#/statistics');
    await expect(page.locator('main li', { hasText: 'Geschichte mit Details' })).toHaveCount(1);
  });

  test('an encrypted export needs its passphrase to import', async ({ page }, info) => {
    await finishStoryExercise(page);
    await page.goto('/#/settings');
    await page.getByRole('checkbox', { name: /mit Passwort verschlüsseln/ }).click();
    await page.getByLabel('Passwort', { exact: true }).fill('correct horse battery');
    await page.getByLabel('Passwort wiederholen').fill('correct horse battery');
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Verschlüsselt exportieren' }).click(),
    ]);
    const file = info.outputPath('backup.encrypted.json');
    await download.saveAs(file);

    await page.locator('input[type=file]').setInputFiles(file);
    await page.getByLabel('Passwort', { exact: true }).last().fill('wrong passphrase!');
    await page.getByRole('button', { name: 'Entschlüsseln' }).click();
    await expect(page.getByText('Falsches Passwort oder die Datei wurde verändert.')).toBeVisible();
    await page.getByLabel('Passwort', { exact: true }).last().fill('correct horse battery');
    await page.getByRole('button', { name: 'Entschlüsseln' }).click();
    await expect(page.getByText(/Die Datei enthält 1 Ergebnisse/)).toBeVisible();
    await expect(page.getByText('0 neu, 1 schon vorhanden.')).toBeVisible();
  });

  test('an exercise pauses by itself when the tab is hidden', async ({ page }) => {
    await page.goto('/#/exercise/eye-focus');
    await page.getByRole('button', { name: 'Los geht' }).click();
    await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible({ timeout: 10000 });
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(page.getByText('Die Übung wurde pausiert')).toBeVisible();
  });

  test('without IndexedDB the app still works and says results are not saved', async ({ page }) => {
    await page.addInitScript(() => { Object.defineProperty(window, 'indexedDB', { value: undefined, configurable: true }); });
    await finishStoryExercise(page);
    await expect(page.getByText('Dieses Ergebnis wird nicht dauerhaft gespeichert.')).toBeVisible();
  });

  test('arrow keys change the speed of a reading exercise live', async ({ page }) => {
    await page.goto('/#/exercise/reading-rsvp');
    await page.getByRole('button', { name: 'Los geht' }).click();
    const speed = page.locator('.speed__val');
    await expect(speed).toBeVisible({ timeout: 10000 });
    const before = Number.parseInt(await speed.innerText(), 10);
    await page.keyboard.press('ArrowUp');
    await expect(speed).toHaveText(`${before + 25} WPM`);
    await page.getByRole('button', { name: 'Langsamer' }).click();
    await page.getByRole('button', { name: 'Langsamer' }).click();
    await expect(speed).toHaveText(`${before - 25} WPM`);
  });
});

test('the app works offline after the first visit', async ({ page, context }) => {
  await skipOnboarding(page);
  await page.goto('/');
  await expect(page.getByText(/funktioniert jetzt auch ohne Internet/)).toBeVisible({ timeout: 20000 });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  // Exercise content comes from the offline cache too.
  await page.goto('/#/exercise/memory-sentence');
  await expect(page.getByRole('button', { name: 'Los geht' })).toBeEnabled({ timeout: 10000 });
});
