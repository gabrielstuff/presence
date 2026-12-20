import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { parseConfig, storageKey } from '../src/composables/config.ts';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test('touch zones, save locally, export, import and reject malformed JSON', async ({ page }) => {
  const state = async () => {
    const json = await page.evaluate(key => localStorage.getItem(key), storageKey);
    if (!json) throw new Error('Expected saved settings');
    return parseConfig(json);
  };
  await page.addInitScript(() => {
    MediaDevices.prototype.getUserMedia = async () => {
      throw new DOMException('denied', 'NotAllowedError');
    };
  });
  await page.goto('/');
  await page.locator('#toggleDebug').tap();
  await page.locator('#useZones').tap();
  await page.locator('#editWait').tap();
  await page.locator('#redraw').tap();
  const box = await page.locator('#zones').boundingBox();
  if (!box) throw new Error('The camera overlay is not visible');
  for (const [x, y] of [
    [0.1, 0.3],
    [0.3, 0.3],
    [0.1, 0.85],
  ] as const) {
    await page.touchscreen.tap(box.x + x * box.width, box.y + y * box.height);
  }
  await page.locator('#finishDraw').tap();
  await page.locator('#plus').tap();
  const saved = await state();
  expect(saved.wait).toHaveLength(3);
  expect(saved.wait[0]?.[0]).toBeCloseTo(0.1, 2);
  expect(saved.mode).toBe('installation');
  expect(saved.crowd).toBe(4);
  const event = page.waitForEvent('download');
  await page.locator('#export').tap();
  const download = await event;
  const buffer = await readFile(await download.path());
  const exported: unknown = JSON.parse(buffer.toString());
  expect(exported).toEqual(saved);
  await page.reload();
  await page.locator('#toggleDebug').tap();
  await expect(page.locator('#useZones')).toBeChecked();
  await expect(page.locator('#crowd')).toHaveText('4');
  await page.locator('#minus').tap();
  const upload = (data: Buffer) =>
    page
      .locator('#json')
      .setInputFiles({ name: 'presence.json', mimeType: 'application/json', buffer: data });
  await upload(Buffer.from('{"version":123}'));
  await expect(page.locator('#configNote')).toContainText('invalide');
  expect((await state()).crowd).toBe(3);
  await upload(buffer);
  await expect(page.locator('#configNote')).toContainText('importés');
  expect(await state()).toEqual(saved);
  expect(await page.pageErrors()).toEqual([]);
});
