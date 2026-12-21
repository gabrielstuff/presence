import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { type Config, defaults, parseConfig, storageKey } from '../src/composables/config.ts';
import { anchors } from '../src/composables/presence-policy.ts';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

async function localSettings(page: Page) {
  const json = await page.evaluate(key => localStorage.getItem(key), storageKey);
  if (!json) throw new Error('Expected saved settings');
  return json;
}

async function exportSettings(page: Page) {
  const event = page.waitForEvent('download');
  await page.locator('#export').tap();
  const download = await event;
  return readFile(await download.path());
}

async function cameraBounds(page: Page) {
  const box = await page.locator('#zones').boundingBox();
  if (!box) throw new Error('The camera overlay is not visible');
  return box;
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    MediaDevices.prototype.getUserMedia = async () => {
      throw new DOMException('denied', 'NotAllowedError');
    };
  });
  await page.goto('/reglages');
  await expect(page.locator('#cameraHelp')).toBeVisible();
});

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([]);
});

test('the detection point and ceiling controls follow the zone mode', async ({ page }) => {
  const toggle = page.locator('#useZones');
  const selector = page.locator('#anchor');
  const ceiling = page.locator('#ceilingTools');
  await expect(selector).toBeHidden();
  await expect(ceiling).toBeHidden();
  await toggle.tap();
  await expect(selector).toHaveValue('feet');
  for (const [id, label, hint] of anchors) {
    await selector.selectOption({ label });
    await expect(page.locator('#modeHint')).toHaveText(hint);
    await expect(ceiling).toBeVisible({ visible: id === 'overhead' });
    expect(parseConfig(await localSettings(page)).settings.anchor).toBe(id);
  }
  await selector.selectOption('overhead');
  await toggle.tap();
  await expect(selector).toBeHidden();
  await expect(ceiling).toBeHidden();
  await toggle.tap();
  await expect(selector).toHaveValue('overhead');
  await expect(ceiling).toBeVisible();
});

test('zone stability is adjustable, saved and restored from JSON', async ({ page }) => {
  const slider = page.locator('#stability');
  await page.locator('#advanced > summary').tap();
  await expect(slider).toBeHidden();
  await page.locator('#useZones').tap();
  await expect(slider).toBeVisible();
  await expect(slider).toHaveValue('1');
  await slider.press('ArrowRight');
  await expect(page.locator('#stabilityValue')).toHaveText('1,1 s');
  const buffer = await exportSettings(page);
  expect(parseConfig(buffer.toString()).settings.stability).toBe(1.1);
  await slider.press('Home');
  expect(parseConfig(await localSettings(page)).settings.stability).toBe(0);
  await page.reload();
  await expect(slider).toHaveValue('0');
  await page.locator('#json').setInputFiles({
    name: 'profil.json',
    mimeType: 'application/json',
    buffer,
  });
  await expect(slider).toHaveValue('1.1');
  await page.locator('#useZones').tap();
  await expect(page.locator('#stabilityTools')).toHaveAttribute('hidden', '');
});

async function dragWaitingZone(page: Page) {
  await page.locator('#useZones').tap();
  const before = parseConfig(await localSettings(page));
  const box = await cameraBounds(page);
  // From inside the inactive waiting zone on the left to the top right.
  await page.mouse.move(box.x + 0.18 * box.width, box.y + 0.65 * box.height);
  await page.mouse.down();
  await page.mouse.move(box.x + 0.68 * box.width, box.y + 0.25 * box.height, { steps: 4 });
  await expect(page.locator('#editWait')).toHaveAttribute('aria-pressed', 'true');
  expect(parseConfig(await localSettings(page))).toEqual(before);
  return before;
}

test('dragging a zone moves all its vertices together and saves on release', async ({ page }) => {
  const before = await dragWaitingZone(page);
  await page.mouse.up();
  const after = parseConfig(await localSettings(page));
  expect(after.play).toEqual(before.play);
  expect(after.wait).toHaveLength(before.wait.length);
  for (const [i, [x, y]] of before.wait.entries()) {
    expect(after.wait[i][0] - x).toBeCloseTo(0.5, 2);
    expect(after.wait[i][1] - y).toBeCloseTo(-0.4, 2);
  }
});

test('closing settings mid-drag discards the preview', async ({ page }) => {
  const before = await dragWaitingZone(page);
  await page.keyboard.press('Escape');
  await expect(page.locator('#debug')).toBeHidden();
  await page.mouse.up();
  await page.keyboard.press('x');
  await expect(page.locator('#zones')).toBeVisible();
  await page.locator('#save').tap();
  await expect(page.locator('#debug')).toBeHidden();
  expect(parseConfig(await localSettings(page))).toEqual(before);
});

test('swapping zones survives reload and is unavailable while drawing', async ({ page }) => {
  await page.locator('#useZones').tap();
  const before = parseConfig(await localSettings(page));
  const swap = page.locator('#swapZones');
  await expect(swap).toBeVisible();
  await page.locator('#redraw').tap();
  await expect(swap).toBeHidden();
  await page.locator('#cancelDraw').tap();
  await swap.tap();
  expect(parseConfig(await localSettings(page))).toEqual({ ...before, wait: before.play, play: before.wait });
  await page.reload();
  await swap.tap();
  expect(parseConfig(await localSettings(page))).toEqual(before);
});

test('touch zones, save locally, export, import and reject malformed JSON', async ({ page }) => {
  const state = async () => parseConfig(await localSettings(page));
  await page.locator('#useZones').tap();
  await page.locator('#anchor').selectOption('head');
  await page.locator('#editWait').tap();
  await page.locator('#redraw').tap();
  const box = await cameraBounds(page);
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
  expect(saved.settings.anchor).toBe('head');
  expect(saved.crowd).toBe(4);
  const buffer = await exportSettings(page);
  const exported: unknown = JSON.parse(buffer.toString());
  expect(exported).toEqual(saved);
  await page.reload();
  await expect(page.locator('#useZones')).toBeChecked();
  await expect(page.locator('#anchor')).toHaveValue('head');
  await page.locator('#anchor').selectOption('hips');
  await expect(page.locator('#crowd')).toHaveText('4');
  await page.locator('#minus').tap();
  await page.locator('#file').setInputFiles(join(import.meta.dirname, '../src/demo.mp4'));
  const movie = page.locator('#source');
  const url = await movie.evaluate((video: HTMLVideoElement) => video.src);
  const before = await state();
  expect(before.media.film).toEqual(['demo.mp4']);
  expect(before.crowd).toBe(3);
  expect(before.settings.anchor).toBe('hips');
  const upload = (data: Buffer) =>
    page
      .locator('#json')
      .setInputFiles({ name: 'presence.json', mimeType: 'application/json', buffer: data });
  await upload(Buffer.from('{"version":123}'));
  await expect(page.locator('#configNote')).toContainText('invalide');
  expect(await state()).toEqual(before);
  await expect(movie).toHaveJSProperty('src', url);
  await expect(page.locator('#media').getByText('demo.mp4', { exact: true })).toBeVisible();
  await upload(buffer);
  await expect(page.locator('#configNote')).toContainText('importés');
  await expect(page.locator('#anchor')).toHaveValue('head');
  expect(await state()).toEqual(saved);
});

async function checkBlockedSave(page: Page, original: string, expected: Config) {
  const warning = page.locator('#saved');
  await expect(warning).toHaveAttribute('data-state', 'error');
  await expect(warning).toBeVisible();
  await expect(warning).toContainText('JSON');
  await page.locator('#save').tap();
  await expect(page.locator('#debug')).toBeVisible();
  await expect(warning).toHaveAttribute('data-state', 'error');
  const exported: unknown = JSON.parse((await exportSettings(page)).toString());
  expect(exported).toEqual(expected);
  expect(await localSettings(page)).toBe(original);
}

test('reload and edits preserve malformed and future local settings byte for byte', async ({ page }) => {
  const future = JSON.stringify({ ...defaults('installation'), version: 99, crowd: 7 });
  const config = defaults('installation');
  const unknownAnchor = JSON.stringify({ ...config, settings: { ...config.settings, anchor: 'future' } });
  for (const json of ['{"version":', future, unknownAnchor]) {
    await page.evaluate(({ key, json }) => localStorage.setItem(key, json), { key: storageKey, json });
    await page.reload();
    await expect(page.locator('#cameraHelp')).toBeVisible();
    expect(await localSettings(page)).toBe(json);
    await expect(page.locator('#useZones')).not.toBeChecked();
    await page.locator('#useZones').tap();
    await checkBlockedSave(page, json, defaults('installation'));
  }
});

test('a full storage quota preserves the last save and still allows exporting edits', async ({ page }) => {
  await page.locator('#useZones').tap();
  const saved = await localSettings(page);
  const config = parseConfig(saved);
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('Storage full', 'QuotaExceededError');
    };
  });
  await page.locator('#plus').tap();
  await expect(page.locator('#crowd')).toHaveText(String(config.crowd + 1));
  await checkBlockedSave(page, saved, { ...config, crowd: config.crowd + 1 });
});
