import { expect, test } from '@playwright/test';

test('the illustrated guide opens without starting the player or requesting a camera', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.addInitScript(() => {
    MediaDevices.prototype.getUserMedia = async () => {
      sessionStorage.setItem('cameraRequested', 'yes');
      throw new Error('The guide must not request the camera');
    };
  });
  for (const route of ['/guide', '/guide/', '/guide/index.html']) {
    await page.goto(route);
    await expect(page.getByRole('heading', { name: 'Installe Présence' })).toBeVisible();
    await expect(page.locator('video, canvas')).toHaveCount(0);
    await expect(page.locator('main section')).toHaveCount(6);
    await expect(page.locator('.button')).toHaveAttribute('href', 'https://presence.echo-null.com/reglages');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const loaded = await page.evaluate(() => Array.from(document.images).every(img => img.naturalWidth > 0));
    expect(loaded).toBe(true);
  }
  await page.getByRole('link', { name: '2. Près et loin' }).click();
  await expect(page.locator('#distance h2')).toBeInViewport();
  await expect(page.locator('#distance ol')).toContainText('Pieds');
  await expect(page.locator('#distance ol')).toContainText('Calibrer en mètres');
  await expect(page.locator('#comparaison figcaption')).toHaveCount(2);
  await page.getByRole('link', { name: '3. Gauche et droite' }).click();
  await expect(page.locator('#hauteur figcaption')).toHaveCount(2);
  await expect(page.locator('#hauteur')).toContainText('Interaction 0');
  await expect(page.locator('#hauteur')).toContainText('Interaction 1');
  await page.getByRole('link', { name: '4. Caméra' }).click();
  await expect(page.locator('#angles h2')).toBeInViewport();
  await expect(page.locator('#angles h3')).toHaveText(['Près de l’écran', 'Sur le côté', 'Au plafond']);
  await expect(page.locator('#angles img')).toHaveCount(3);
  await page.getByRole('link', { name: '5. Essai' }).click();
  await expect(page.locator('#essai h2')).toBeInViewport();
  await page.getByRole('checkbox').first().check();
  await expect(page.getByRole('checkbox').first()).toBeChecked();
  const pdf = await page.request.get('/guide/presence.pdf');
  expect(pdf.ok()).toBe(true);
  expect(pdf.headers()['content-type']).toContain('application/pdf');
  expect(await page.evaluate(() => sessionStorage.getItem('cameraRequested'))).toBeNull();
  expect(await page.pageErrors()).toEqual([]);
});
