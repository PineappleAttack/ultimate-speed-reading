import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('speedr.settings.v1')) {
      localStorage.setItem('speedr.settings.v1', JSON.stringify({ onboardingDone: true, photosensitivityAccepted: true, firstRunAt: Date.now() }));
    }
  });
  await page.clock.install();
});

const start = async (page, id) => {
  await page.goto(`/#/exercise/${id}`);
  await page.getByRole('button', { name: 'Los geht' }).click();
  await page.clock.runFor(4500);
};

test('speed is chosen before the start and remembered', async ({ page }) => {
  await page.goto('/#/exercise/eye-saccade');
  const group = page.getByRole('group', { name: 'Tempo' });
  await expect(group.getByRole('radio', { name: 'Normal' })).toBeChecked();
  await group.getByRole('radio', { name: 'Schnell' }).check();
  await expect(group.getByRole('radio', { name: 'Schnell' })).toBeChecked();
  await page.reload();
  await expect(page.getByRole('group', { name: 'Tempo' }).getByRole('radio', { name: 'Schnell' })).toBeChecked();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('speedr.settings.v1')).eyeSpeed)).toBe('fast');
});

test('static and flashing exercises have no speed control', async ({ page }) => {
  for (const id of ['eye-peripheral', 'eye-palming', 'eye-schulte']) {
    await page.goto(`/#/exercise/${id}`);
    await expect(page.getByRole('button', { name: 'Los geht' })).toBeVisible();
    await expect(page.getByRole('group', { name: 'Tempo' })).toHaveCount(0);
  }
});

test('speed can change during a run; a slowed run is kept but does not count for the level', async ({ page }) => {
  await start(page, 'eye-saccade');
  const live = page.getByRole('group', { name: 'Tempo' });
  await expect(live).toBeVisible();
  await live.getByRole('radio', { name: 'Langsam' }).check();
  await expect(page.getByRole('status').filter({ hasText: 'Tempo: Langsam' })).toBeAttached();
  // 36 jumps at 1.5 s would be 54 s; slow takes longer than that.
  await page.clock.runFor(60000);
  await expect(page.getByLabel('Anzahl')).toHaveCount(0);
  await page.clock.runFor(30000);
  await page.getByRole('spinbutton').fill('5');
  await page.getByRole('button').last().click();
  await expect(page.getByText('langsameres Tempo')).toBeVisible();
});

test('reduced motion does not allow fast', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#/exercise/eye-pursuit');
  await expect(page.getByRole('radio', { name: 'Schnell' })).toBeDisabled();
  await expect(page.getByRole('radio', { name: 'Langsam' })).toBeEnabled();
});

test('settings page offers the default speed', async ({ page }) => {
  await page.goto('/#/settings');
  await page.getByLabel('Tempo der Augenübungen').selectOption('slow');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('speedr.settings.v1')).eyeSpeed)).toBe('slow');
});
