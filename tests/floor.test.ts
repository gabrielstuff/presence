import test from 'node:test';
import assert from 'node:assert/strict';
import { defaults, parseConfig } from '../src/composables/config.ts';
import { mapFloor, sameFraming, validFloor, type FloorCalibration } from '../src/composables/floor.ts';
import { contains, type Point } from '../src/composables/geometry.ts';
import { Presence } from '../src/composables/presence.ts';
import { occupancy } from '../src/composables/presence-policy.ts';

// Independent pinhole projection, tilted sideways to avoid a horizontal test line.
function project(x: number, metres: number): Point {
  const scale = 1 + metres + 0.12 * x;
  return [0.5 + (0.7 * x + 0.04 * metres) / scale, 0.1 + 1.6 / scale];
}
const floor: FloorCalibration = {
  near: 1,
  far: 4,
  threshold: 2,
  corners: [project(-1, 1), project(1, 1), project(1, 4), project(-1, 4)],
  aspect: 16 / 9,
};

function visitor(metres: number) {
  const [x, y] = project(0, metres);
  return Array.from({ length: 33 }, (_, i) => ({ x, y: i >= 29 ? y : 0.3, z: 0, visibility: 1 }));
}

await test('four corners recover depth across the floor and draw the same boundary as detection', () => {
  assert.ok(validFloor(floor));
  const map = mapFloor(floor);
  for (const x of [-1, -0.5, 0, 0.5, 1]) {
    for (const metres of [1, 1.25, 1.99, 2, 2.01, 2.5, 3.8, 4]) {
      const [u, v] = project(x, metres);
      const point = { x: u, y: v };
      const measured = map.distance(point);
      assert.ok(measured !== undefined && Math.abs(measured - metres) < 1e-9);
      assert.equal(contains(map.zones.wait, point), metres >= 2);
      assert.equal(contains(map.zones.play, point), metres <= 2);
    }
  }
  for (const [x, y] of [project(0, 0.95), project(0, 4.1), project(1.1, 2)]) {
    assert.equal(map.distance({ x, y }), undefined);
  }
});

await test('calibration works with parallel lines and preserves the original zones and old files', () => {
  const config = defaults('installation');
  assert.deepEqual(parseConfig(JSON.stringify(config)), config);
  config.floor = {
    ...floor,
    corners: [
      [0, 1],
      [1, 1],
      [1, 0],
      [0, 0],
    ],
  };
  assert.deepEqual(parseConfig(JSON.stringify(config)), config);
  assert.equal(mapFloor(config.floor).distance({ x: 0.4, y: 0.5 }), 2.5);
  const poses = [visitor(2)];
  const manual = { wait: config.wait, play: config.play };
  for (const anchor of ['head', 'hips', 'center', 'overhead'] as const) {
    assert.deepEqual(occupancy({ poses }, config, anchor), occupancy({ poses }, manual, anchor));
  }
});

await test('reject invalid calibration before replacing a stored setup', () => {
  const [a, b, c, d] = floor.corners;
  for (const bad of [
    { near: -1 },
    { far: 1 },
    { threshold: 1 },
    { threshold: 4 },
    { threshold: '2' },
    { aspect: 0 },
    { corners: [a, b, c] },
    { corners: [a, a, b, c] },
    { corners: [b, a, c, d] },
    { corners: [c, d, a, b] },
    { corners: [a, b, [0.45, 0.78], d] },
    { corners: [a, b, c, [0, -0.1]] },
  ]) {
    const invalid = { ...floor, ...bad };
    assert.equal(validFloor(invalid), false);
    assert.throws(() => parseConfig(JSON.stringify({ ...defaults('installation'), floor: invalid })));
  }
});

await test('only visible feet inside the measured rectangle can trigger, waiting wins on the line', () => {
  const config = { ...defaults('installation'), floor };
  const hidden = visitor(1.5);
  for (const i of [29, 30, 31, 32]) hidden[i].visibility = 0;
  const poses = [visitor(1.6), visitor(2), visitor(3), visitor(5), hidden];
  const result = occupancy({ poses }, config, 'feet', 16 / 9);
  assert.deepEqual(
    result.points.map(p => p.zone),
    ['play', 'wait', 'wait', 'outside'],
  );
  assert.equal(result.count, 1);
  assert.equal(result.waiting, 2);
  assert.equal(result.points[3].metres, undefined);
  assert.equal(sameFraming(floor, 4 / 3), false);
  assert.equal(occupancy({ poses }, config, 'feet', 4 / 3).count, 0);
});

await test('one second of stability starts playback only inside the selected distance', () => {
  const config = { ...defaults('installation'), floor };
  const state = new Presence();
  function observe(t: number, metres: number, width = 640) {
    state.observe(
      { width, height: 360, poses: [visitor(metres)], faces: [], found: true, inferenceMs: 1 },
      t,
      t,
      config,
    );
    return state.present(t, config.settings.pause * 1000);
  }
  for (let t = 0; t < 2000; t += 200) assert.equal(observe(t, 3), false);
  for (let t = 2000; t < 3000; t += 200) assert.equal(observe(t, 1.8), false);
  assert.equal(observe(3000, 1.8), true);
  assert.equal(observe(3400, 3), true);
  assert.equal(observe(3800, 3), false);
  for (let t = 4000; t <= 5400; t += 200) assert.equal(observe(t, 1.8, 480), false);
});
