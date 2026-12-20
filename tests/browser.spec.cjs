const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

const demo = path.join(__dirname, '../dist/demo.mp4');

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([]);
});

// Replace only the camera. The actual models, renderer and player run in the browser.
async function installCamera(page, photo) {
  const file = path.join(__dirname, 'fixtures', photo);
  if (!fs.existsSync(file)) {
    const response = await page.request.get(`https://storage.googleapis.com/mediapipe-assets/${photo}`);
    await expect(response).toBeOK();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, await response.body());
  }
  await page.addInitScript(
    imageURL => {
      window.personVisible = false;
      window.requests = 0;
      MediaDevices.prototype.getUserMedia = async () => {
        window.requests++;
        const image = new Image();
        image.src = imageURL;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = 640;
        canvas.height = 480;
        const ctx = canvas.getContext('2d');
        const stream = canvas.captureStream(15);
        window.track = stream.getVideoTracks()[0];
        function draw() {
          if (!stream.active) return;
          ctx.fillStyle = '#303030';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          if (window.personVisible) ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
          requestAnimationFrame(draw);
        }
        draw();
        return stream;
      };
    },
    'data:image/jpeg;base64,' + fs.readFileSync(file, 'base64'),
  );
}

for (const { initial, alternate, photo } of [
  { initial: 'both', alternate: 'body', photo: 'pose.jpg' },
  { initial: 'facing', alternate: 'face', photo: 'portrait.jpg' },
]) {
  test.describe(initial, () => {
    const mobile = initial === 'facing';
    if (mobile) test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

    test(`auto-start, pause, resume, stop and switch to ${alternate}`, async ({ page }) => {
      await installCamera(page, photo);
      await page.goto('/');
      const movie = page.locator('#source');
      const position = () => movie.evaluate(video => video.currentTime);
      const presence = page.locator('#presence');
      await expect(page.locator('#mode')).toHaveValue(initial);
      await expect(presence).toBeVisible({ timeout: 60_000 });
      await expect(presence).toHaveText('En attente');
      await expect(movie).toHaveJSProperty('paused', true);
      expect(await position()).toBe(0);

      await page.evaluate(() => {
        window.personVisible = true;
      });
      await expect.poll(position).toBeGreaterThan(0.25);
      await page.evaluate(() => {
        window.personVisible = false;
      });
      await expect(movie).toHaveJSProperty('paused', true);
      await expect(presence).toHaveText('En attente');
      const pausedAt = await position();
      await page.evaluate(() => {
        window.personVisible = true;
      });
      await expect.poll(position).toBeGreaterThan(pausedAt);

      if (mobile) {
        await page.locator('#toggleDebug').tap();
        await page.locator('#advanced > summary').tap();
        await expect(page.locator('#angleSettings')).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        await page.locator('#angle').fill('5');
        await expect(page.locator('#angleValue')).toHaveText('5°');
        await expect(presence).toHaveText('Hors tolérance');
        await expect(movie).toHaveJSProperty('paused', true);
        await page.locator('#angle').fill('25');
        await expect(movie).toHaveJSProperty('paused', false);
        await page.locator('#closeDebug').tap();
      }

      await page.locator('#file').setInputFiles(demo);
      await expect(page.locator('#filename')).toHaveText('demo.mp4');
      await expect(movie).toHaveJSProperty('paused', false);
      expect(await page.evaluate(() => window.requests)).toBe(1);
      await page.locator('#stop').click();
      await expect(movie).toHaveJSProperty('paused', true);
      expect(await page.evaluate(() => window.track.readyState)).toBe('ended');

      await page.locator('#toggleDebug').click();
      if (!(await page.locator('#mode').isVisible())) await page.locator('#advanced > summary').click();
      await page.selectOption('#mode', alternate);
      await expect(page.locator('#angleSettings')).toBeHidden();
      await page.locator('#closeDebug').click();
      await page.locator('#start').click();
      await expect(movie).toHaveJSProperty('paused', false, { timeout: 60_000 });
      expect(await page.evaluate(() => window.requests)).toBe(2);
    });
  });
}

test('the setup and standalone camera previews both stay monochrome', async ({ page }) => {
  await installCamera(page, 'portrait.jpg');
  await page.goto('/');
  await page.locator('#toggleDebug').click();
  await expect(page.locator('#cameraPreview')).toHaveCSS('filter', 'grayscale(1)');
  await page.goto('/camera-test.html');
  await page.locator('#test').click();
  await expect(page.locator('#preview')).toHaveJSProperty('paused', false);
  await expect(page.locator('#preview')).toHaveCSS('filter', 'grayscale(1)');
});

test('a late permission grant cannot reopen a stopped camera', async ({ page }) => {
  await page.addInitScript(() => {
    MediaDevices.prototype.getUserMedia = () =>
      new Promise(resolve => {
        window.grant = () => {
          const stream = document.createElement('canvas').captureStream();
          window.track = stream.getVideoTracks()[0];
          resolve(stream);
        };
      });
  });
  await page.goto('/');
  await page.waitForFunction(() => !!window.grant);
  await page.locator('#stop').click();
  await page.evaluate(() => window.grant());
  await expect.poll(() => page.evaluate(() => window.track.readyState)).toBe('ended');
  await expect(page.locator('#camera')).toHaveJSProperty('srcObject', null);
  await expect(page.locator('#start')).toBeEnabled();
});

test.describe('Chrome', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'Chrome permission and WebGL controls');

  test('native denial, new video, retry with user gesture and playback error', async ({
    page,
    context,
    baseURL,
  }) => {
    await page.addInitScript(() => {
      const native = MediaDevices.prototype.getUserMedia;
      window.gestures = [];
      MediaDevices.prototype.getUserMedia = function (options) {
        window.gestures.push(navigator.userActivation.isActive);
        return native.call(this, options);
      };
    });
    await context.grantPermissions([], { origin: baseURL });
    await page.goto('/');
    const help = page.locator('#cameraHelp');
    await expect(help).toBeVisible();
    expect(await page.evaluate(() => window.gestures)).toEqual([false]);
    await page.locator('#file').setInputFiles(demo);
    await expect.poll(() => page.evaluate(() => window.gestures.length)).toBe(2);
    await expect(help).toBeVisible();

    await context.grantPermissions(['camera'], { origin: baseURL });
    await page.locator('#start').click();
    await expect(page.locator('#presence')).toBeVisible({ timeout: 60_000 });
    expect(await page.evaluate(() => window.gestures)).toEqual([false, expect.any(Boolean), true]);
    await expect(help).toBeHidden();
    await page.locator('#stop').click();

    await page.locator('#camera').evaluate(camera => {
      camera.play = () => Promise.reject(new DOMException('play blocked', 'NotAllowedError'));
    });
    await page.locator('#start').click();
    await expect(page.locator('#message')).toContainText('Caméra autorisée');
    await expect(page.locator('#camera')).toHaveJSProperty('srcObject', null);
    await expect(help).toBeHidden();
  });

  test('iframe camera policy provides a direct link', async ({ page, baseURL }) => {
    await page.route('**/parent-test', route =>
      route.fulfill({
        contentType: 'text/html',
        body: `<iframe src="/" allow="camera 'none'"></iframe>`,
      }),
    );
    await page.goto('/parent-test');
    const frame = page.frameLocator('iframe');
    await expect(frame.locator('#cameraHelp')).toBeVisible();
    await expect(frame.locator('#openDirect')).toHaveAttribute('href', baseURL + '/');
  });

  test('debug shortcuts, fullscreen fallback and context loss', async ({ page }) => {
    await page.addInitScript(() => {
      MediaDevices.prototype.getUserMedia = () =>
        Promise.reject(new DOMException('denied', 'NotAllowedError'));
    });
    await page.goto('/');
    await expect(page.locator('#cameraHelp')).toBeVisible();
    await page.keyboard.press('Space');
    await expect(page.locator('#debug')).toBeVisible();
    await page.locator('#advanced > summary').click();
    await page.locator('#pause').press('Space');
    await expect(page.locator('#debug')).toBeVisible();
    await page.locator('#closeDebug').click();
    const screen = page.locator('#screen');
    await screen.evaluate(element => {
      element.requestFullscreen = undefined;
    });
    await page.locator('#fullscreen').click();
    await expect(screen).toHaveClass(/theater/);
    await page.keyboard.press('Escape');
    await expect(screen).not.toHaveClass(/theater/);
    await page.locator('#film').evaluate(canvas => {
      canvas.getContext('webgl').getExtension('WEBGL_lose_context').loseContext();
    });
    await expect(page.locator('#start')).toBeDisabled();
    await expect(page.locator('#message')).toContainText('WebGL');
  });
});

test('late models and frames cannot affect the current camera after a restart or mute', async ({ page }) => {
  await installCamera(page, 'portrait.jpg');
  // Keep the real camera and inference sessions. Control only the worker replies.
  await page.addInitScript(() => {
    window.closedWorkers = new Set();
    let count = 0;
    window.Worker = class {
      id = ++count;
      postMessage({ type, bitmap }) {
        if (type === 'init') {
          const ready = () => this.onmessage({ data: { type: 'ready', delegate: 'test' } });
          if (this.id === 1) window.finishOld = ready;
          else ready();
          return;
        }
        const { width, height } = bitmap;
        bitmap.close();
        window.nextFrame = () =>
          this.onmessage({
            data: { type: 'result', found: true, inferenceMs: 1, faces: [{}], poses: [], width, height },
          });
      }
      terminate() {
        window.closedWorkers.add(this.id);
      }
    };
  });
  await page.goto('/');
  await page.waitForFunction(() => window.finishOld !== undefined);
  await page.locator('#stop').click();
  await page.locator('#start').click();
  await page.waitForFunction(() => window.nextFrame !== undefined);
  await page.evaluate(() => {
    window.finishOld();
    window.track.dispatchEvent(new Event('mute'));
    window.stale = window.nextFrame;
    window.stale();
  });
  await page.waitForFunction(() => window.nextFrame !== window.stale);
  expect(await page.evaluate(() => [...window.closedWorkers])).toEqual([1]);
  await expect(page.locator('#source')).toHaveJSProperty('paused', true);
  await page.evaluate(() => window.nextFrame());
  await expect(page.locator('#source')).toHaveJSProperty('paused', false);
  await page.locator('#stop').click();
  expect(await page.evaluate(() => [...window.closedWorkers])).toEqual([1, 2]);
});
