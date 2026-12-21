import { test, expect } from '@playwright/test';
import { defaults, storageKey } from '../src/composables/config.ts';
import { installCamera, type CameraWindow, type Visitor } from './fixtures.ts';

declare const window: CameraWindow;

test('installation: waiting, solo playback, group acceleration and pause', async ({ page }) => {
  const config = defaults('installation');
  // The same person has feet near y=0.63 at the back and y=0.80 at the front.
  config.wait = [
    [0, 0],
    [0.5, 0],
    [0.5, 0.7],
    [0, 0.7],
  ];
  config.play = [
    [0, 0.7],
    [1, 0.7],
    [1, 1],
    [0, 1],
  ];
  config.crowd = 2;
  Object.assign(config.settings, { speed: 50, solo: 60, group: 2, pause: 0.3 });

  await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), {
    key: storageKey,
    value: JSON.stringify(config),
  });
  await installCamera(page, 'pose.jpg', [[0, 0]]);

  await page.goto('/reglages');
  await expect(page.locator('#useZones')).toBeChecked();
  const counts = page.locator('#counts');
  const movie = page.locator('#source');
  const move = (visitors: Visitor[]) =>
    page.evaluate(points => {
      window.visitors = points;
    }, visitors);
  const position = () => movie.evaluate((video: HTMLVideoElement) => video.currentTime);
  const speed = () => movie.evaluate((video: HTMLVideoElement) => (video.paused ? 0 : video.playbackRate));

  await expect(counts).toContainText('Attente 1 · Interaction 0', { timeout: 60_000 });
  await expect(movie).toHaveJSProperty('paused', true);
  expect(await position()).toBe(0);

  await move([
    [0, 0],
    [320, 80],
  ]);
  await expect(counts).toContainText('Attente 1 · Interaction 1');
  await expect(page.locator('#presence')).toHaveText('Présence détectée');
  await expect(movie).toHaveJSProperty('paused', false);
  await expect.poll(position).toBeGreaterThan(0.25);
  const solo = await speed();
  expect(solo).toBeGreaterThanOrEqual(0.5);
  expect(solo).toBeLessThan(0.6);

  await move([
    [0, 80],
    [320, 80],
  ]);
  await expect(counts).toContainText('Attente 0 · Interaction 2');
  await expect.poll(speed).toBe(1);

  await move([[0, 0]]);
  await expect(counts).toContainText('Attente 1 · Interaction 0');
  await expect(movie).toHaveJSProperty('paused', true);
  expect(await page.pageErrors()).toEqual([]);
});
