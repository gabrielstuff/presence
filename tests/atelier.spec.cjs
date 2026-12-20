const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

async function posePhoto(request) {
  const file = path.join(__dirname, 'fixtures', 'pose.jpg');
  if (fs.existsSync(file)) return fs.readFileSync(file, 'base64');
  const response = await request.get('https://storage.googleapis.com/mediapipe-assets/pose.jpg');
  await expect(response).toBeOK();
  return (await response.body()).toString('base64');
}

test('installation: waiting, solo playback, group acceleration and pause', async ({ page }) => {
  const { defaults, storageKey } = await import('../dist/config.mjs');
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

  // Replace only the camera input. MediaPipe finds both poses and their feet.
  await page.addInitScript(
    ({ config, storageKey, photo }) => {
      localStorage.setItem(storageKey, JSON.stringify(config));
      window.visitors = [[0, 0]];
      MediaDevices.prototype.getUserMedia = async () => {
        const image = new Image();
        image.src = 'data:image/jpeg;base64,' + photo;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = 640;
        canvas.height = 480;
        const ctx = canvas.getContext('2d');
        const stream = canvas.captureStream(15);
        function draw() {
          if (!stream.active) return;
          ctx.fillStyle = '#303030';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          for (const [x, y] of window.visitors) ctx.drawImage(image, 180, 27, 640, 640, x, y, 320, 320);
          requestAnimationFrame(draw);
        }
        draw();
        return stream;
      };
    },
    { config, storageKey, photo: await posePhoto(page.request) },
  );

  await page.goto('/');
  await page.locator('#toggleDebug').click();
  await expect(page.locator('#useZones')).toBeChecked();
  const counts = page.locator('#counts');
  const movie = page.locator('#source');
  const move = visitors =>
    page.evaluate(points => {
      window.visitors = points;
    }, visitors);
  const position = () => movie.evaluate(video => video.currentTime);
  const speed = () => movie.evaluate(video => (video.paused ? 0 : video.playbackRate));

  await expect(counts).toContainText('Attente 1 · Interaction 0', { timeout: 60_000 });
  await expect(movie).toHaveJSProperty('paused', true);
  expect(await position()).toBe(0);

  await move([
    [0, 0],
    [320, 80],
  ]);
  await expect(counts).toContainText('Attente 1 · Interaction 1');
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
