import assert from 'node:assert/strict';
import test from 'node:test';
import { projectionScale } from '../src/presenters/renderer.ts';

await test('cover fills the canvas and contain fits the full image without stretching', () => {
  for (const [width, height] of [
    [390, 844],
    [1920, 1080],
    [5120, 1440],
    [605, 605],
  ]) {
    for (const [videoWidth, videoHeight] of [
      [1920, 1080],
      [720, 1280],
      [640, 640],
    ]) {
      const screen = { width, height };
      const movie = { videoWidth, videoHeight };
      for (const fit of ['cover', 'contain'] as const) {
        const [x, y] = projectionScale(screen, movie, fit);
        assert.equal(fit === 'cover' ? Math.min(x, y) : Math.max(x, y), 1);
        const aspect = (width * x) / (height * y);
        assert.ok(Math.abs(aspect - videoWidth / videoHeight) < 1e-10);
      }
    }
  }
});
