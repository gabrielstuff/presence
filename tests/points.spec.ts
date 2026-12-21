import { test, expect, type Page } from '@playwright/test';
import type { Anchor } from '../src/composables/presence-policy.ts';
import { defaults, storageKey } from '../src/composables/config.ts';
import { installCamera, type CameraWindow, type Visitor } from './fixtures.ts';

declare const window: CameraWindow;

async function installZones(page: Page, anchor: Anchor) {
  const config = defaults('installation');
  config.wait = [
    [0, 0],
    [0.5, 0],
    [0.5, 1],
    [0, 1],
  ];
  config.play = [
    [0.5, 0],
    [1, 0],
    [1, 1],
    [0.5, 1],
  ];
  config.settings.pause = 0;
  config.settings.anchor = anchor;
  await page.addInitScript(({ key, config }) => localStorage.setItem(key, JSON.stringify(config)), {
    key: storageKey,
    config,
  });
}

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([]);
});

test('each pose anchor moves the same white point without opening another camera', async ({ page }) => {
  await installZones(page, 'feet');
  await installCamera(page, 'pose.jpg', [[0, 0]]);
  await page.goto('/reglages');
  const marker = page.locator('#markers span');
  await expect(marker).toHaveCount(1, { timeout: 60_000 });
  await expect(marker).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(page.locator('#counts')).toContainText('Attente 1 · Interaction 0');
  async function height(anchor: string) {
    await page.selectOption('#anchor', anchor);
    await expect(marker).toHaveCount(1);
    return marker.evaluate((point: HTMLElement) => parseFloat(point.style.top));
  }
  const feet = await height('feet');
  const hips = await height('hips');
  const head = await height('head');
  const center = await height('center');
  expect(head).toBeLessThan(center);
  expect(center).toBeLessThan(hips);
  expect(hips).toBeLessThan(feet);
  await page.selectOption('#anchor', 'overhead');
  await expect(marker).toHaveCount(0);
  await page.selectOption('#anchor', 'head');
  await expect(marker).toHaveCount(1, { timeout: 60_000 });
  expect(await page.evaluate(() => window.requests)).toBe(1);
  await page.locator('#stop').click();
  await expect(marker).toHaveCount(0);
});

test('overhead view works without remote models, locates two silhouettes, holds still and resets on recalibration', async ({
  page,
}) => {
  await installZones(page, 'overhead');
  await page.addInitScript(() => {
    window.requests = 0;
    window.visitors = [];
    MediaDevices.prototype.getUserMedia = async () => {
      window.requests++;
      const canvas = document.createElement('canvas');
      canvas.width = 640;
      canvas.height = 480;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Missing camera fixture');
      const stream = canvas.captureStream(20);
      const draw = () => {
        if (!stream.active) return;
        ctx.fillStyle = '#ccc';
        ctx.fillRect(0, 0, 640, 480);
        for (const [x, y] of window.visitors) {
          ctx.fillStyle = '#333';
          ctx.beginPath();
          ctx.ellipse(x, y, 38, 25, 0, 0, 2 * Math.PI);
          ctx.fill();
        }
        requestAnimationFrame(draw);
      };
      draw();
      return stream;
    };
  });
  const external: string[] = [];
  await page.route(/https:\/\/.*/, route => {
    external.push(route.request().url());
    return route.abort();
  });
  await page.goto('/reglages');
  const movie = page.locator('#source');
  const markers = page.locator('#markers span');
  const status = page.locator('#ceilingStatus');
  const counts = page.locator('#counts');
  const move = (visitors: Visitor[]) =>
    page.evaluate(visitors => {
      window.visitors = visitors;
    }, visitors);
  await expect(status).toHaveText('Sol calibré');
  await expect(movie).toHaveJSProperty('paused', true);
  await move([[160, 240]]);
  await expect(counts).toContainText('Attente 1 · Interaction 0');
  await expect(movie).toHaveJSProperty('paused', true);
  // Keep the visitor still. Exchanging the contours must change playback too.
  await page.locator('#swapZones').click();
  await expect(counts).toContainText('Attente 0 · Interaction 1');
  await expect(page.locator('#presence')).toContainText('Vérification de la stabilité');
  await expect(movie).toHaveJSProperty('paused', true);
  await expect(movie).toHaveJSProperty('paused', false);
  await page.locator('#swapZones').click();
  await expect(counts).toContainText('Attente 1 · Interaction 0');
  await expect(movie).toHaveJSProperty('paused', true);
  await move([
    [160, 240],
    [480, 240],
  ]);
  await expect(markers).toHaveCount(2);
  await expect(counts).toContainText('Attente 1 · Interaction 1');
  const coordinates = await markers.evaluateAll(elements =>
    elements
      .map(el => {
        const dot = el.getBoundingClientRect();
        const frame = el.parentElement?.getBoundingClientRect();
        if (!frame) throw new Error('Marker outside preview');
        return [
          Math.round(((dot.x + dot.width / 2 - frame.x) / frame.width) * 100),
          Math.round(((dot.y + dot.height / 2 - frame.y) / frame.height) * 100),
        ];
      })
      .sort((a, b) => a[0] - b[0]),
  );
  expect(coordinates).toEqual([
    [25, 50],
    [75, 50],
  ]);
  await expect(movie).toHaveJSProperty('paused', false);
  await page.locator('#save').click();
  await expect(markers.first()).toBeHidden();
  await expect.poll(() => movie.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0.2);
  await move([]);
  await expect(movie).toHaveJSProperty('paused', true);
  await page.keyboard.press('x');
  await expect(markers).toHaveCount(0);
  await page.locator('#recalibrate').click();
  await expect(status).toContainText('Calibration en cours');
  await expect(status).toHaveText('Sol calibré');
  await move([[480, 240]]);
  await expect(movie).toHaveJSProperty('paused', false);
  await page.locator('#stop').click();
  await expect(markers).toHaveCount(0);
  await expect(movie).toHaveJSProperty('paused', true);
  expect(await page.evaluate(() => window.requests)).toBe(1);
  expect(external).toEqual([]);
});

test('switching to the ceiling camera while a pose model loads ignores its late reply', async ({ page }) => {
  await installZones(page, 'feet');
  await installCamera(page, 'pose.jpg');
  await page.addInitScript(() => {
    class SlowWorker {
      onmessage?: (event: { data: unknown }) => void;
      postMessage() {
        document.documentElement.dataset.loading = 'yes';
        window.addEventListener(
          'late-ready',
          () => this.onmessage?.({ data: { type: 'ready', delegate: 'test' } }),
          { once: true },
        );
      }
      terminate() {
        document.documentElement.dataset.closed = 'yes';
      }
    }
    Object.defineProperty(window, 'Worker', { value: SlowWorker });
  });
  await page.goto('/reglages');
  await expect(page.locator('html')).toHaveAttribute('data-loading', 'yes');
  await page.selectOption('#anchor', 'overhead');
  await expect(page.locator('html')).toHaveAttribute('data-closed', 'yes');
  await page.evaluate(() => window.dispatchEvent(new Event('late-ready')));
  await expect(page.locator('#ceilingStatus')).toHaveText('Sol calibré');
  await expect(page.locator('#source')).toHaveJSProperty('paused', true);
  expect(await page.evaluate(() => window.requests)).toBe(1);
  expect(await page.evaluate(() => window.track.readyState)).toBe('live');
});
