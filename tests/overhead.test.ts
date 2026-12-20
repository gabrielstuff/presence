import assert from 'node:assert/strict';
import test from 'node:test';
import { createOverhead } from '../src/composables/overhead.ts';

const width = 160;
const height = 120;

function scene(centres: [number, number][] = [], light = 140) {
  const frame = new Uint8ClampedArray(width * height * 4).fill(light);
  for (const [x, y] of centres) {
    for (let row = y - 10; row < y + 10; row++) {
      const left = 4 * (row * width + x - 8);
      frame.fill(50, left, left + 16 * 4);
    }
  }
  return frame;
}

function calibrated() {
  const engine = createOverhead(width, height);
  for (let i = 0; i < 15; i++) assert.deepEqual(engine.scan(scene()), []);
  assert.equal(engine.ready, true);
  return engine;
}

await test('calibration restarts on a crossing, then tolerates a global exposure change', () => {
  const engine = createOverhead(width, height);
  for (let i = 0; i < 14; i++) assert.deepEqual(engine.scan(scene([[10 + i * 10, 50]])), []);
  assert.equal(engine.ready, false);
  for (let i = 0; i < 15; i++) assert.deepEqual(engine.scan(scene()), []);
  assert.equal(engine.ready, true);
  for (const light of [80, 140, 200]) assert.deepEqual(engine.scan(scene([], light)), []);
  assert.throws(() => engine.scan(new Uint8ClampedArray(14)));
});

await test('ceiling counts stationary silhouettes without faces, tolerates a seam and sees them leave', () => {
  const engine = calibrated();
  const pair = scene([
    [40, 60],
    [120, 90],
  ]);
  for (let row = 58; row < 62; row++) pair.fill(140, 4 * (width * row + 32), 4 * (width * row + 48));
  assert.deepEqual(engine.scan(pair), []);
  for (let frame = 0; frame < 100; frame++)
    assert.deepEqual(
      engine.scan(pair).sort((a, b) => a.x - b.x),
      [
        { x: 0.25, y: 0.5 },
        { x: 0.75, y: 0.75 },
      ],
    );
  assert.deepEqual(engine.scan(scene([[120, 90]])), [{ x: 0.75, y: 0.75 }]);
  assert.deepEqual(engine.scan(scene()), []);
  assert.deepEqual(engine.scan(pair), []);
});

await test('ceiling rejects speckles, stripes and isolated flashes', () => {
  const engine = calibrated();
  const floor = scene();
  for (let i = 0; i < floor.length; i += 100) floor[i] = 0;
  floor.fill(0, 4 * width * 20, 4 * width * 23);
  for (let frame = 0; frame < 6; frame++) assert.deepEqual(engine.scan(floor), []);
  assert.deepEqual(engine.scan(scene([[100, 40]])), []);
  assert.deepEqual(engine.scan(floor), []);
});

await test('two fast visitors remain counted across skipped frames in a narrow field of view', () => {
  const engine = calibrated();
  const crossing = (y: number) =>
    engine.scan(
      scene([
        [35, y],
        [125, height - y],
      ]),
    );
  assert.deepEqual(crossing(12), []);
  for (const y of [42, 80, 108]) {
    const points = crossing(y).sort((a, b) => a.x - b.x);
    assert.deepEqual(points, [
      { x: 35 / width, y: y / height },
      { x: 125 / width, y: (height - y) / height },
    ]);
  }
  assert.deepEqual(engine.scan(scene()), []);
});
