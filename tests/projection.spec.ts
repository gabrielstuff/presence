import { test, expect, type Page } from '@playwright/test';
import { join } from 'node:path';
import { parseConfig, storageKey } from '../src/composables/config.ts';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    MediaDevices.prototype.getUserMedia = async () => {
      throw new DOMException('denied', 'NotAllowedError');
    };
  });
});

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([]);
});

async function expectFilmOnly(page: Page) {
  await expect(page).toHaveURL('/');
  await expect(page.locator('#debug')).toBeHidden();
  await expect(page.locator('body')).toHaveText('', { useInnerText: true });
  await expect(page.locator('button:visible, input:visible, a:visible')).toHaveCount(0);
  const film = page.locator('#film');
  await expect(film).toHaveCSS('cursor', 'none');
  expect(await film.boundingBox()).toEqual({ x: 0, y: 0, ...page.viewportSize() });
}

test('the only projected content is the film, even on camera or fullscreen refusal', async ({ page }) => {
  await page.addInitScript(() => {
    Element.prototype.requestFullscreen = function () {
      this.setAttribute('data-requested', 'true');
      return Promise.reject(new TypeError('fullscreen disabled'));
    };
  });
  await page.goto('/');
  await expect(page.locator('#cameraHelp')).toHaveJSProperty('hidden', false);
  await page.mouse.move(70, 50);
  await page.keyboard.press('Space');
  await page.keyboard.press('Control+x');
  await expectFilmOnly(page);
  await page.locator('#film').click();
  await expect(page.locator('#screen')).toHaveAttribute('data-requested', 'true');
  await expectFilmOnly(page);
  await page.keyboard.type('/reglages');
  await expect(page).toHaveURL('/reglages');
  await expect(page.locator('#cameraHelp')).toBeVisible();
  await page.keyboard.press('Shift+X');
  await expectFilmOnly(page);
});

test('saving and history navigation preserve the paused local film and its position', async ({ page }) => {
  await page.goto('/reglages');
  await expect(page.locator('#cameraHelp')).toBeVisible();
  const movie = page.locator('#source');
  await page.locator('#file').setInputFiles(join(import.meta.dirname, '../src/demo.mp4'));
  await expect(movie).not.toHaveAttribute('data-demo');
  await expect.poll(() => movie.evaluate((v: HTMLVideoElement) => v.readyState)).toBeGreaterThanOrEqual(2);
  const src = await movie.evaluate((v: HTMLVideoElement) => v.src);
  await page.locator('#seek').fill('40');
  await expect.poll(() => movie.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0);
  const position = await movie.evaluate((v: HTMLVideoElement) => v.currentTime);
  await page.locator('#advanced > summary').click();
  await page.selectOption('#fit', 'contain');
  await page.locator('#save').click();
  await expectFilmOnly(page);
  const json = await page.evaluate(key => localStorage.getItem(key), storageKey);
  expect(parseConfig(json ?? '').settings.fit).toBe('contain');
  await page.goBack();
  await expect(page.locator('#debug')).toBeVisible();
  await page.goForward();
  await expectFilmOnly(page);
  await page.keyboard.press('x');
  await expect(page.locator('#fit')).toHaveValue('contain');
  await page.keyboard.press('Escape');
  await expectFilmOnly(page);
  await expect(movie).toHaveJSProperty('paused', true);
  await expect(movie).toHaveJSProperty('src', src);
  await expect(movie).toHaveJSProperty('currentTime', position);
});

test('WebGL reframes a paused film when rotating or switching to the entire image', async ({ page }) => {
  const scale = () =>
    page.locator('#film').evaluate((film: HTMLCanvasElement) => {
      const gl = film.getContext('webgl');
      if (!gl) throw new Error('Missing WebGL');
      const program: unknown = gl.getParameter(gl.CURRENT_PROGRAM);
      if (!(program instanceof WebGLProgram)) return [];
      const location = gl.getUniformLocation(program, 'projection');
      if (!location) return [];
      const vector: unknown = gl.getUniform(program, location);
      return vector instanceof Float32Array ? [...vector] : [];
    });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect.poll(async () => (await scale())[0]).toBeGreaterThan(1);
  expect((await scale())[1]).toBeCloseTo(1);
  await expectFilmOnly(page);
  await page.setViewportSize({ width: 1500, height: 500 });
  await expect.poll(async () => (await scale())[1]).toBeGreaterThan(1);
  expect((await scale())[0]).toBeCloseTo(1);
  await page.keyboard.press('x');
  await page.locator('#advanced > summary').click();
  await expect(page.locator('#fit')).toHaveValue('cover');
  await page.selectOption('#fit', 'contain');
  await page.locator('#save').click();
  await expect.poll(async () => (await scale())[0]).toBeLessThan(1);
  expect((await scale())[1]).toBeCloseTo(1);
  await expect(page.locator('#source')).toHaveJSProperty('paused', true);
  await expectFilmOnly(page);
});

test('an unfinished zone stays editable when saving', async ({ page }) => {
  await page.goto('/reglages');
  await expect(page.locator('#cameraHelp')).toBeVisible();
  await page.locator('#useZones').check();
  await page.locator('#redraw').click();
  await page.locator('#save').click();
  await expect(page.locator('#saved')).toContainText('tracé');
  await expect(page.locator('#draftTools')).toBeVisible();
  await page.locator('#cancelDraw').click();
  await page.locator('#save').click();
  await expectFilmOnly(page);
});
