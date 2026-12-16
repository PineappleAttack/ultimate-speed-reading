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

test('E9 search field: follow the frame, count the letter, see a result', async ({ page }) => {
  await begin(page, 'eye-search');
  await expect(page.getByRole('img')).toBeVisible();
  await page.clock.runFor(30000);
  await page.getByLabel('Anzahl').fill('6');
  await page.getByRole('button', { name: 'Auswerten' }).click();
  await expect(page.getByText('Anzahl (eingegeben / tatsächlich)')).toBeVisible();
});

test('E10 steady gaze: count the digit, see a result', async ({ page }) => {
  await begin(page, 'eye-steady');
  await expect(page.getByRole('img')).toBeVisible();
  await page.clock.runFor(60000);
  await page.getByLabel('Anzahl').fill('5');
  await page.getByRole('button', { name: 'Auswerten' }).click();
  await expect(page.getByText('Anzahl (eingegeben / tatsächlich)')).toBeVisible();
});

test('E11 ring span: ten rounds of lit dots, then a result', async ({ page }) => {
  await begin(page, 'eye-ring');
  for (let i = 0; i < 10; i++) {
    await stepUntilVisible(page, page.getByRole('button', { name: 'Bestätigen' }), 100, 120);
    await page.getByRole('button', { name: 'Oben', exact: true }).click();
    await page.getByRole('button', { name: 'Bestätigen' }).click();
  }
  await expect(page.getByText('Genauigkeit')).toBeVisible();
});

test('M9 operation span: sums and letters, then recall', async ({ page }) => {
  await begin(page, 'memory-opspan');
  for (let s = 0; s < 4; s++) {
    for (let guard = 0; guard < 10 && !(await page.getByLabel('Buchstaben in der Reihenfolge').isVisible()); guard++) {
      const stimmt = page.getByRole('button', { name: 'Stimmt', exact: true });
      if (await stimmt.isVisible()) await stimmt.click();
      await page.clock.runFor(1100);
    }
    await page.getByLabel('Buchstaben in der Reihenfolge').fill('X');
    await page.getByRole('button', { name: 'Weiter' }).click();
  }
  await expect(page.getByText('Richtige Rechnungen')).toBeVisible();
});

test('M10 names and numbers: study, then enter numbers', async ({ page }) => {
  await begin(page, 'memory-names');
  await page.clock.runFor(20000);
  const inputs = page.getByRole('spinbutton');
  await expect(inputs).toHaveCount(4);
  await inputs.first().fill('11');
  await page.getByRole('button', { name: 'Auswerten' }).click();
  await expect(page.getByText('Richtige Paare')).toBeVisible();
});

test('M11 pattern grid: six rounds, then a result', async ({ page }) => {
  await begin(page, 'memory-pattern');
  for (let i = 0; i < 6; i++) {
    await stepUntilVisible(page, page.getByRole('button', { name: 'Bestätigen' }), 100, 120);
    await page.getByRole('button', { name: 'Zeile 1, Spalte 1' }).click();
    await page.getByRole('button', { name: 'Bestätigen' }).click();
  }
  await expect(page.getByText('Genauigkeit')).toBeVisible();
});

test('E12 clock jumps: follow the marker, tap a number, eight rounds', async ({ page }) => {
  await begin(page, 'eye-clock');
  for (let i = 0; i < 8; i++) {
    await stepUntilVisible(page, page.getByRole('button', { name: 'Zahl 12' }).and(page.locator(':enabled')), 200, 120);
    await page.getByRole('button', { name: 'Zahl 12' }).click();
  }
  await expect(page.getByText('Genauigkeit')).toBeVisible();
});

test('E13 gap ring: sixteen trials answered with the arrow keys', async ({ page }) => {
  await begin(page, 'eye-gap');
  for (let i = 0; i < 16; i++) {
    await stepUntilVisible(page, page.getByRole('button', { name: 'Oben' }).and(page.locator(':enabled')), 100, 60);
    await page.keyboard.press('ArrowUp');
  }
  await expect(page.getByText('Richtige Richtungen')).toBeVisible();
});

test('E14 double task: shape and spoke, twelve trials', async ({ page }) => {
  await begin(page, 'eye-double');
  for (let i = 0; i < 12; i++) {
    await stepUntilVisible(page, page.getByRole('button', { name: 'Kreis' }), 100, 80);
    await page.getByRole('button', { name: 'Kreis' }).click();
    await page.getByRole('button', { name: 'Oben', exact: true }).click();
    await page.getByRole('button', { name: 'Bestätigen' }).click();
  }
  await expect(page.getByText('Genauigkeit')).toBeVisible();
});

test('M12 box updating: watch the changes, enter the numbers', async ({ page }) => {
  await begin(page, 'memory-updating');
  await page.clock.runFor(30000);
  const inputs = page.getByRole('spinbutton');
  await expect(inputs).toHaveCount(3);
  for (let k = 0; k < 3; k++) await inputs.nth(k).fill('1');
  await page.getByRole('button', { name: 'Auswerten' }).click();
  await expect(page.getByText('Richtige Kästchen')).toBeVisible();
});

test('M13 place memory: study the grid, then tap places', async ({ page }) => {
  await begin(page, 'memory-places');
  await page.clock.runFor(8000);
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Feld Zeile 1, Spalte 1' }).click();
  await expect(page.getByText('Richtige Orte')).toBeVisible();
});

test('M14 order memory: see the words, put them in order', async ({ page }) => {
  await begin(page, 'memory-order');
  await page.clock.runFor(12000);
  for (let i = 0; i < 5; i++) await page.locator('.ol__btn').first().click();
  await page.getByRole('button', { name: 'Auswerten' }).click();
  await expect(page.getByText('Richtig geordnete Wortpaare')).toBeVisible();
});

test('E15 palming: dark countdown, finishes by itself, no score', async ({ page }) => {
  await begin(page, 'eye-palming');
  await expect(page.getByRole('img')).toBeVisible();
  await page.clock.runFor(62000);
  await expect(page.getByText('Zeit')).toBeVisible();
  await expect(page.locator('.res__score')).toHaveCount(0);
});

for (const id of ['eye-swinging', 'eye-shifting', 'eye-blinking', 'eye-nearfar']) {
  test(`${id} relaxation break finishes by itself, no score`, async ({ page }) => {
    await begin(page, id);
    await expect(page.getByRole('img')).toBeVisible();
    await page.clock.runFor(62000);
    await expect(page.getByText('Zeit')).toBeVisible();
    await expect(page.locator('.res__score')).toHaveCount(0);
  });
}

test('E20 line return sprint: twelve codes picked after the jump', async ({ page }) => {
  await begin(page, 'eye-return');
  const opt = page.locator('.lr__opt:enabled').first();
  for (let i = 0; i < 12; i++) {
    await stepUntilVisible(page, opt, 100, 60);
    await opt.click();
  }
  await expect(page.getByText('Richtig gelesene Kürzel')).toBeVisible();
});

test('E21 jump targets: tap each target as it appears', async ({ page }) => {
  await begin(page, 'eye-targets');
  const target = page.getByRole('button', { name: 'Ziel', exact: true });
  for (let i = 0; i < 20; i++) {
    await stepUntilVisible(page, target, 100, 40);
    await target.click();
  }
  await expect(page.getByText('Treffer', { exact: true })).toBeVisible();
  await expect(page.getByText('Mittlere Zeit bis zum Treffer')).toBeVisible();
});
