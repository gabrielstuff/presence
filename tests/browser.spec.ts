import { test, expect } from '@playwright/test';
import { join } from 'node:path';
import { installCamera, type CameraWindow } from './fixtures.ts';

const demo = join(import.meta.dirname, '../src/demo.mp4');

declare const window: CameraWindow & {
  grant: () => void;
  gestures: boolean[];
  closedWorkers: Set<number>;
  finishOld: () => void;
  nextFrame: () => void;
  stale: () => void;
};

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([]);
});

test('a missing startup script keeps projection black and shows help only in settings', async ({ page }) => {
  await page.route('**/*.js', route => route.abort());
  await page.goto('/');
  await expect(page.locator('#film')).toBeVisible();
  await expect(page.locator('#film')).toHaveCSS('background-color', 'rgb(0, 0, 0)');
  await expect(page.locator('body')).toHaveText('', { useInnerText: true });
  await expect(page.locator('button:visible, input:visible, a:visible')).toHaveCount(0);
  await expect(page.locator('#source')).toHaveJSProperty('paused', true);
  await page.goto('/reglages');
  await expect(page.getByText(/rechargez la page/i).filter({ visible: true })).toBeVisible();
});

for (const { initial, alternate, photo } of [
  { initial: 'both', alternate: 'body', photo: 'pose.jpg' },
  { initial: 'facing', alternate: 'face', photo: 'portrait.jpg' },
] as const) {
  test.describe(initial, () => {
    const mobile = initial === 'facing';
    if (mobile) test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

    test(`auto-start, pause, resume, stop and switch to ${alternate}`, async ({ page }) => {
      await installCamera(page, photo);
      await page.goto('/');
      await expect.poll(() => page.evaluate(() => window.requests)).toBe(1);
      await expect(page.locator('#debug')).toBeHidden();
      await page.keyboard.press('x');
      const movie = page.locator('#source');
      const position = () => movie.evaluate((video: HTMLVideoElement) => video.currentTime);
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
        await page.locator('#advanced > summary').tap();
        await expect(page.locator('#angleSettings')).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        await page.locator('#angle').fill('5');
        await expect(page.locator('#angleValue')).toHaveText('5°');
        await expect(presence).toHaveText('Hors tolérance');
        await expect(movie).toHaveJSProperty('paused', true);
        await page.locator('#angle').fill('25');
        await expect(movie).toHaveJSProperty('paused', false);
      }

      await page.locator('#file').setInputFiles(demo);
      await expect(page.locator('#filename')).toHaveText('demo.mp4');
      await expect(movie).toHaveJSProperty('paused', false);
      expect(await page.evaluate(() => window.requests)).toBe(1);
      await page.locator('#stop').click();
      await expect(movie).toHaveJSProperty('paused', true);
      expect(await page.evaluate(() => window.track.readyState)).toBe('ended');

      if (!(await page.locator('#mode').isVisible())) await page.locator('#advanced > summary').click();
      await page.selectOption('#mode', alternate);
      await expect(page.locator('#angleSettings')).toBeHidden();
      await page.locator('#start').click();
      await page.locator('#closeDebug').click();
      await expect(page.locator('#debug')).toBeHidden();
      await expect(movie).toHaveJSProperty('paused', false, { timeout: 60_000 });
      expect(await page.evaluate(() => window.requests)).toBe(2);
    });
  });
}

test('the setup and standalone camera previews both stay monochrome', async ({ page }) => {
  await installCamera(page, 'portrait.jpg');
  await page.goto('/reglages');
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
          const [track] = stream.getVideoTracks();
          if (!track) throw new Error('The delayed camera has no video track');
          window.track = track;
          resolve(stream);
        };
      });
  });
  await page.goto('/reglages');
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
      const { mediaDevices } = navigator;
      const getUserMedia = mediaDevices.getUserMedia.bind(mediaDevices);
      window.gestures = [];
      mediaDevices.getUserMedia = options => {
        window.gestures.push(navigator.userActivation.isActive);
        return getUserMedia(options);
      };
    });
    await context.grantPermissions([], { origin: baseURL });
    await page.goto('/reglages');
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

    await page.locator('#camera').evaluate((camera: HTMLVideoElement) => {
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
        body: `<iframe src="/reglages" allow="camera 'none'"></iframe>`,
      }),
    );
    await page.goto('/parent-test');
    const frame = page.frameLocator('iframe');
    await expect(frame.locator('#cameraHelp')).toBeVisible();
    await expect(frame.locator('#openDirect')).toHaveJSProperty('href', baseURL + '/');
  });

  test('settings shortcuts, fullscreen fallback and context loss', async ({ page }) => {
    await page.addInitScript(() => {
      MediaDevices.prototype.getUserMedia = () =>
        Promise.reject(new DOMException('denied', 'NotAllowedError'));
      Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined });
    });
    await page.goto('/reglages');
    await expect(page.locator('#cameraHelp')).toBeVisible();
    const settings = page.locator('#debug');
    await page.locator('#advanced > summary').click();
    await page.locator('#pause').press('x');
    await expect(settings).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(settings).toBeHidden();
    await page.keyboard.press('Space');
    await expect(settings).toBeHidden();
    await page.keyboard.press('x');
    await expect(settings).toBeVisible();
    await page.locator('#fullscreen').click();
    await expect(settings).toBeHidden();
    await expect(page.locator('#film')).toBeVisible();
    await page.locator('#film').evaluate((canvas: HTMLCanvasElement) => {
      const extension = canvas.getContext('webgl')?.getExtension('WEBGL_lose_context');
      if (!extension) throw new Error('WebGL context loss is unavailable');
      extension.loseContext();
    });
    await expect(page.locator('#start')).toBeDisabled();
    const message = page.locator('#message');
    await expect(message).toBeHidden();
    await page.keyboard.press('x');
    await expect(message).toBeVisible();
    await expect(message).toContainText('WebGL');
  });
});

test('late models and frames cannot affect the current camera after a restart or mute', async ({ page }) => {
  await installCamera(page, 'portrait.jpg');
  // Keep the real camera and inference sessions. Control only the worker replies.
  await page.addInitScript(() => {
    window.closedWorkers = new Set();
    let count = 0;
    class ControlledWorker {
      id = ++count;
      onmessage?: (event: { data: unknown }) => void;
      postMessage(message: { type: 'init' } | { type: 'frame'; bitmap: ImageBitmap }) {
        if (message.type === 'init') {
          const ready = () => this.onmessage?.({ data: { type: 'ready', delegate: 'test' } });
          if (this.id === 1) window.finishOld = ready;
          else ready();
          return;
        }
        const { bitmap } = message;
        const { width, height } = bitmap;
        bitmap.close();
        window.nextFrame = () =>
          this.onmessage?.({
            data: { type: 'result', found: true, inferenceMs: 1, faces: [{}], poses: [], width, height },
          });
      }
      terminate() {
        window.closedWorkers.add(this.id);
      }
    }
    Object.defineProperty(window, 'Worker', { value: ControlledWorker });
  });
  await page.goto('/reglages');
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
