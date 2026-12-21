import { test, expect, type Page } from '@playwright/test';
import { installCamera, type CameraWindow } from './fixtures.ts';
import { parseConfig, storageKey } from '../src/composables/config.ts';

declare const window: CameraWindow;

async function settings(page: Page) {
  return parseConfig(await page.evaluate(key => localStorage.getItem(key) ?? '', storageKey));
}

async function setup(page: Page) {
  await installCamera(page, 'pose.jpg', [[160, 0]]);
  await page.goto('/reglages');
  await page.locator('#useZones').check();
  await page.locator('#floorEdit').click();
  await expect(page.locator('#floorHint')).toContainText('près à gauche');
}

async function mark(page: Page, touch = false) {
  const map = page.locator('#floorMap');
  await map.scrollIntoViewIfNeeded();
  const box = await map.boundingBox();
  if (!box) throw Error('Missing floor overlay');
  for (const [x, y] of [
    [0.05, 0.94],
    [0.95, 0.94],
    [0.78, 0.48],
    [0.22, 0.48],
  ]) {
    const position = { x: box.width * x, y: box.height * y };
    if (touch) await map.tap({ position });
    else await map.click({ position });
  }
}

test('two rows at the same x use the calibrated limit, preserve free zones and survive reload', async ({
  page,
}) => {
  await setup(page);
  const original = await settings(page);
  await mark(page);
  await expect(page.locator('#floorMap polygon')).toHaveCount(2);
  await page.locator('#floorApply').click();
  await expect(page.locator('#zoneTools')).toBeHidden();
  const counts = page.locator('#counts');
  const film = page.locator('#source');
  await expect(counts).toContainText('Attente 1 · Interaction 0', { timeout: 60_000 });
  await expect(film).toHaveJSProperty('paused', true);
  await expect(page.locator('#markers span')).toHaveAttribute('data-distance', / m$/);
  await page.evaluate(() => {
    window.visitors = [[160, 80]];
  });
  await expect(counts).toContainText('Attente 0 · Interaction 1');
  await expect(film).toHaveJSProperty('paused', false);
  await page.locator('#floorLimit').fill('1.1');
  await page.locator('#floorLimit').blur();
  await expect(counts).toContainText('Attente 1 · Interaction 0');
  await expect(film).toHaveJSProperty('paused', true);
  const saved = await settings(page);
  expect(saved.floor?.threshold).toBe(1.1);
  expect(saved.wait).toEqual(original.wait);
  expect(saved.play).toEqual(original.play);
  await page.reload();
  await expect(page.locator('#floorLimit')).toHaveValue('1.1');
  await page.locator('#anchor').selectOption('head');
  await expect(page.locator('#floorMap')).toBeHidden();
  await expect(page.locator('#zones')).toBeVisible();
  await page.locator('#anchor').selectOption('feet');
  await page.locator('#floorManual').click();
  await expect(page.locator('#zones')).toBeVisible();
  expect(await settings(page)).toEqual(original);
  await page.locator('#json').setInputFiles({
    name: 'floor.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(saved)),
  });
  await expect(page.locator('#floorLimit')).toHaveValue('1.1');
  await expect(page.locator('#floorMap')).toBeVisible();
  expect(await settings(page)).toEqual(saved);
  expect(await page.pageErrors()).toEqual([]);
});

test.describe('touch', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
  test('unfinished, invalid and cancelled calibrations leave the stored setup intact', async ({ page }) => {
    await setup(page);
    const original = await settings(page);
    await expect(page.locator('#floorApply')).toBeDisabled();
    await page.locator('#save').tap();
    await expect(page.locator('#saved')).toContainText('tracé');
    await mark(page, true);
    await expect(page.locator('#floorApply')).toBeEnabled();
    await page.locator('#floorTarget').fill('5');
    await expect(page.locator('#floorApply')).toBeDisabled();
    await page.locator('#floorFar').fill('6');
    await expect(page.locator('#floorApply')).toBeEnabled();
    await page.locator('#floorUndo').tap();
    await expect(page.locator('#floorApply')).toBeDisabled();
    await page.locator('#floorCancel').tap();
    expect(await settings(page)).toEqual(original);
    await page.locator('#floorEdit').tap();
    await mark(page, true);
    await page.locator('#floorApply').tap();
    await page.locator('#floorLimit').fill('10');
    await page.locator('#floorLimit').blur();
    await expect(page.locator('#floorLimit')).toHaveValue('2');
    expect((await settings(page)).floor?.threshold).toBe(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(await page.pageErrors()).toEqual([]);
  });
});
