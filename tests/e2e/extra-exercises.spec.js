import { test, expect } from '@playwright/test';

// Skip onboarding and allow flashing stimuli; the fake clock makes timed exercises fast.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('speedr.settings.v1')) {
      localStorage.setItem('speedr.settings.v1', JSON.stringify({ onboardingDone: true, photosensitivityAccepted: true, firstRunAt: Date.now() }));
    }
  });
  await page.clock.install();
});

async function begin(page, id, countdownMs = 4500) {
  await page.goto(`/#/exercise/${id}`);
  await page.getByRole('button', { name: 'Los geht' }).click();
  await page.clock.runFor(countdownMs);
}

/** Advance the fake clock in small steps until the locator shows up. */
async function stepUntilVisible(page, locator, stepMs = 100, maxSteps = 80) {
  for (let i = 0; i < maxSteps && !(await locator.isVisible()); i++) await page.clock.runFor(stepMs);
}

test('E7 zig-zag: watch, add up, see a result', async ({ page }) => {
  await begin(page, 'eye-zigzag');
  await expect(page.getByRole('img')).toBeVisible();
  await page.clock.runFor(60000);
  await page.getByLabel('Summe').fill('1');
  await page.getByRole('button', { name: 'Auswerten' }).click();
  await expect(page.getByText('Summe (eingegeben / tatsächlich)')).toBeVisible();
});

test('E8 focus shift is unscored and finishes by itself', async ({ page }) => {
  await begin(page, 'eye-focus');
  await expect(page.getByText(/Einatmen|Ausatmen/)).toBeVisible();
  await page.clock.runFor(50000);
  await expect(page.getByText('Atemzüge')).toBeVisible();
  await expect(page.locator('.res__score')).toHaveCount(0);
});

test('M7 flash sentence: sentence appears briefly, then must be typed', async ({ page }) => {
  await begin(page, 'memory-sentence', 500);
  await stepUntilVisible(page, page.locator('.fl__sentence'));
  await expect(page.locator('.fl__sentence')).toBeVisible();
  await page.clock.runFor(1200);
  await expect(page.locator('.fl__sentence')).toHaveCount(0);
  for (let i = 0; i < 8; i++) {
    await page.getByLabel(/Welcher Satz/).fill('nichts');
    await page.getByRole('button', { name: i < 7 ? 'Nächster Satz' : 'Auswerten' }).click();
    if (i < 7) await page.clock.runFor(2500);
  }
  await expect(page.getByText('Richtige Wörter')).toBeVisible();
});

test('M8 story details: read, answer five questions', async ({ page }) => {
  await begin(page, 'memory-story');
  await expect(page.locator('article.reading-text')).toBeVisible();
  await page.getByRole('button', { name: 'Fertig gelesen' }).click();
  for (let i = 0; i < 5; i++) {
    await page.getByRole('radio').first().click();
    await page.getByRole('button', { name: i < 4 ? 'Nächste Frage' : 'Auswerten' }).click();
  }
  await expect(page.getByText('Richtige Antworten')).toBeVisible();
});
