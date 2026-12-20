import assert from 'node:assert/strict';
import test from 'node:test';
import { createDetector } from '../dist/detector.js';
import { MAX_VISITORS, occupancy } from '../dist/presence-policy.mjs';

const zones = {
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

function visitor(x, y) {
  const pose = Array.from({ length: 33 }, () => ({ x, y: y / 2, visibility: 1 }));
  for (const index of [29, 30, 31, 32]) pose[index].y = y;
  return pose;
}

test('installation uses multiple bodies without requiring any faces', async () => {
  const detector = await createDetector('installation', {
    FilesetResolver: { forVisionTasks: () => ({}) },
    PoseLandmarker: {
      createFromOptions(_, options) {
        assert.equal(options.numPoses, MAX_VISITORS);
        assert.ok(options.numPoses >= 3);
        return {
          detectForVideo: () => ({ landmarks: [visitor(0.1, 0.6), visitor(0.7, 0.9), visitor(0.9, 0.8)] }),
          close() {},
        };
      },
    },
  });
  const result = detector.detect({ width: 800, height: 600 }, 0);
  const { count, waiting } = occupancy(result, zones);
  assert.equal(count, 2);
  assert.equal(waiting, 1);
  detector.close();
});

test('waiting includes edges and corners even where zones overlap', () => {
  const poses = [visitor(0.5, 0.6), visitor(0.5, 1), visitor(1, 1)];
  const { points } = occupancy({ poses }, zones);
  assert.deepEqual(
    points.map(p => p.zone),
    ['wait', 'wait', 'play'],
  );
});

test('duplicate tracks on opposite sides of the border never trigger playback', () => {
  const poses = [visitor(0.502, 0.75), visitor(0.499, 0.75)];
  for (const order of [poses, [...poses].reverse()]) {
    const { count, waiting } = occupancy({ poses: order }, zones);
    assert.equal(count, 0);
    assert.equal(waiting, 1);
  }
});

test('a concave activation zone classifies floor points, not torsos', () => {
  const play = [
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

test('missing feet, invalid projections and duplicate tracks cannot inflate the group', () => {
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
