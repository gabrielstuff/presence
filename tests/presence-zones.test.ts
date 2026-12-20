import assert from 'node:assert/strict';
import test from 'node:test';
import { createDetector } from '../src/composables/detector.ts';
import { MAX_VISITORS, occupancy } from '../src/composables/presence-policy.ts';
import type { Polygon, Zones } from '../src/composables/geometry.ts';

const zones: Zones = {
  play: [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ],
  wait: [
    [0, 0],
    [0.5, 0],
    [0.5, 1],
    [0, 1],
  ],
};

function visitor(x: number, y: number) {
  const pose = Array.from({ length: 33 }, () => ({ x, y: y / 2, z: 0, visibility: 1 }));
  for (const index of [29, 30, 31, 32]) pose[index].y = y;
  return pose;
}

await test('installation uses multiple bodies without requiring any faces', async () => {
  const detector = await createDetector('installation', {
    FilesetResolver: { forVisionTasks: async () => ({ wasmLoaderPath: '', wasmBinaryPath: '' }) },
    PoseLandmarker: {
      async createFromOptions(_, options) {
        assert.equal(options.numPoses, MAX_VISITORS);
        assert.ok(options.numPoses >= 3);
        return {
          detectForVideo: () => ({ landmarks: [visitor(0.1, 0.6), visitor(0.7, 0.9), visitor(0.9, 0.8)] }),
          close() {},
        };
      },
    },
  });
  const result = detector.detect({ width: 800, height: 600, close() {} }, 0);
  const { count, waiting } = occupancy(result, zones);
  assert.equal(count, 2);
  assert.equal(waiting, 1);
  detector.close();
});

await test('waiting includes edges and corners even where zones overlap', () => {
  const poses = [visitor(0.5, 0.6), visitor(0.5, 1), visitor(1, 1)];
  const { points } = occupancy({ poses }, zones);
  assert.deepEqual(
    points.map(p => p.zone),
    ['wait', 'wait', 'play'],
  );
});

await test('duplicate tracks on opposite sides of the border never trigger playback', () => {
  const poses = [visitor(0.502, 0.75), visitor(0.499, 0.75)];
  for (const order of [poses, [...poses].reverse()]) {
    const { count, waiting } = occupancy({ poses: order }, zones);
    assert.equal(count, 0);
    assert.equal(waiting, 1);
  }
});

await test('a concave activation zone classifies floor points, not torsos', () => {
  const play: Polygon = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0.5, 0.5],
    [0, 1],
  ];
  const poses = [visitor(0.5, 0.875), visitor(0.25, 0.75), visitor(0.8, 0.6)];
  const { points } = occupancy({ poses }, { play, wait: [] });
  assert.deepEqual(
    points.map(p => p.zone),
    ['outside', 'play', 'play'],
  );
});

await test('missing feet, invalid projections and duplicate tracks cannot inflate the group', () => {
  const missing = visitor(0.6, 0.8);
  for (const foot of missing.slice(29)) foot.visibility = 0.5;
  const left = visitor(0.9, 0.8);
  left[30].visibility = left[32].visibility = 0;
  const poses = [missing, visitor(1.1, 0.7), visitor(0.6, NaN), left, visitor(0.901, 0.801)];
  const { count, points } = occupancy({ poses }, zones);
  assert.equal(count, 1);
  assert.equal(points.length, 1);
  assert.equal(occupancy({ faces: [{}] }, zones).count, 0);
});
