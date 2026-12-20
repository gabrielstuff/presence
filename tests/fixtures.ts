import { expect, type Page } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export type Visitor = [number, number];
type Photo = 'portrait.jpg' | 'pose.jpg';

// Scope the camera controls to the Playwright scripts, not the application window.
export interface CameraWindow extends Window {
  visitors: Visitor[];
  personVisible: boolean;
  requests: number;
  track: MediaStreamTrack;
}
declare const window: CameraWindow;

// Replace only the camera. The actual models, renderer and player run in the browser.
export async function installCamera(page: Page, photo: Photo, visitors: Visitor[] = []) {
  const dir = join(import.meta.dirname, 'fixtures');
  const file = join(dir, photo);
  if (!existsSync(file)) {
    const response = await page.request.get(`https://storage.googleapis.com/mediapipe-assets/${photo}`);
    await expect(response).toBeOK();
    mkdirSync(dir, { recursive: true });
    writeFileSync(file, await response.body());
  }
  await page.addInitScript(
    ({ imageURL, visitors }) => {
      window.visitors = visitors;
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
        if (!ctx) throw new Error('Cannot draw the simulated camera');
        const stream = canvas.captureStream(15);
        const [track] = stream.getVideoTracks();
        if (!track) throw new Error('The simulated camera has no video track');
        window.track = track;
        const draw = () => {
          if (!stream.active) return;
          ctx.fillStyle = '#303030';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          if (window.personVisible) ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
          for (const [x, y] of window.visitors) ctx.drawImage(image, 180, 27, 640, 640, x, y, 320, 320);
          requestAnimationFrame(draw);
        };
        draw();
        return stream;
      };
    },
    { imageURL: 'data:image/jpeg;base64,' + readFileSync(file, 'base64'), visitors },
  );
}
