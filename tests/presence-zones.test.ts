import assert from 'node:assert/strict';
import test from 'node:test';
import { createDetector } from '../src/composables/detector.ts';
import {
  anchors,
  defaultAnchor,
  isAnchor,
  MAX_VISITORS,
  occupancy,
} from '../src/composables/presence-policy.ts';
import { polygonError, translatePolygon, type Polygon, type Zones } from '../src/composables/geometry.ts';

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

await test('a concave contour slides to each camera corner without distortion', () => {
  const contour: Polygon = [
    [0.25, 0.25],
    [0.75, 0.25],
    [0.5, 0.5],
    [0.75, 0.75],
    [0.25, 0.75],
  ];
  const original = structuredClone(contour);
  for (const dx of [-1, 1]) {
    for (const dy of [-1, 1]) {
      const moved = translatePolygon(contour, dx, dy);
      assert.deepEqual(moved, original.map(([x, y]) => [x + dx / 4, y + dy / 4]));
      assert.deepEqual(contour, original);
    }
  }
  assert.deepEqual(translatePolygon(zones.play, -1, 1), zones.play);
});

await test('moving a zone at the minimum area preserves its validity', () => {
  const minimum: Polygon = [
    [0, 0],
    [0.1, 0],
    [0.1, 0.05],
    [0, 0.05],
  ];
  assert.equal(polygonError(minimum), null);
  assert.equal(polygonError(translatePolygon(minimum, 0.5, 0)), null);
  assert.equal(polygonError(translatePolygon(minimum, 0.6, 0.6)), null);
  const smaller: Polygon = minimum.map(([x, y]) => [x, y * 0.999]);
  assert.equal(polygonError(translatePolygon(smaller, 0.6, 0.6)), 'area');
});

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

await test('front camera separates near and far visitors at the same horizontal position by their feet', () => {
  const rows: Zones = {
    wait: [
      [0.26, 0.46],
      [0.74, 0.46],
      [0.86, 0.72],
      [0.14, 0.72],
    ],
    play: [
      [0.14, 0.72],
      [0.86, 0.72],
      [0.98, 0.98],
      [0.02, 0.98],
    ],
  };
  const far = visitor(0.5, 0.61);
  const near = visitor(0.5, 0.92);
  const points = occupancy({ poses: [far, near] }, rows, 'feet').points;
  assert.deepEqual(points.map(point => point.zone), ['wait', 'play']);
  for (const index of [29, 30, 31, 32]) near[index].visibility = 0;
  const hidden = occupancy({ poses: [far, near] }, rows, 'feet');
  assert.equal(hidden.count, 0);
  assert.equal(hidden.waiting, 1);
  assert.equal(hidden.points.length, 1);
});

await test('a taller head zone counts a shorter visitor at the same floor level', () => {
  const adult = visitor(0.8, 0.92);
  const child = visitor(0.6, 0.92);
  for (const ear of [7, 8]) {
    adult[ear].y = 0.2;
    child[ear].y = 0.49;
  }
  const poses = [adult, child];
  const play: Polygon = [
    [0.46, 0.08],
    [0.87, 0.08],
    [0.87, 0.35],
    [0.46, 0.35],
  ];
  const narrow = occupancy({ poses }, { ...zones, play }, 'head');
  assert.equal(narrow.count, 1);
  assert.deepEqual(narrow.points.map(point => point.zone), ['play', 'outside']);
  const tall: Polygon = [play[0], play[1], [0.94, 0.95], [0.43, 0.95]];
  const extended = occupancy({ poses }, { ...zones, play: tall }, 'head');
  assert.equal(extended.count, 2);
  assert.deepEqual(extended.points.map(point => point.zone), ['play', 'play']);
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

await test('only registered detection points are accepted and the default remains feet', () => {
  assert.equal(defaultAnchor, 'feet');
  for (const [id] of anchors) assert.ok(isAnchor(id));
  for (const value of ['HEAD', 'toString', 'nose', null, [], {}, 0]) assert.equal(isAnchor(value), false);
});

await test('the marker and zone are calculated from the same selected body location', () => {
  const pose = visitor(0.875, 1);
  for (const side of [0, 1]) {
    pose[7 + side].x = 0.125 + side * 0.25;
    pose[7 + side].y = 0.125;
    pose[11 + side].x = 0.125 + side * 0.25;
    pose[11 + side].y = 0.25;
    pose[23 + side].x = 0.625 + side * 0.25;
    pose[23 + side].y = 0.75;
  }
  const result = { poses: [pose] };
  for (const [anchor, x, y, zone] of [
    ['feet', 0.875, 1, 'play'],
    ['hips', 0.75, 0.75, 'play'],
    ['head', 0.25, 0.125, 'wait'],
    ['center', 0.5, 0.5, 'wait'],
  ] as const) {
    assert.deepEqual(occupancy(result, zones, anchor).points, [{ x, y, zone }]);
  }
  assert.deepEqual(occupancy(result, zones), occupancy(result, zones, 'feet'));
});

await test('head uses visible ears, eyes or nose even when the lower body is out of frame', () => {
  const pose = visitor(0.75, 1);
  const result = { poses: [pose] };
  for (const point of pose) point.visibility = 0;
  for (const i of [0, 2, 5, 7]) pose[i].visibility = 1;
  pose[7].x = 0.5;
  pose[2].x = 0.125;
  pose[5].x = 0.375;
  const head = () => occupancy(result, zones, 'head').points;
  assert.deepEqual(head(), [{ x: 0.25, y: 0.5, zone: 'wait' }]);
  pose[5].x = NaN;
  assert.deepEqual(head(), [{ x: 0.75, y: 0.5, zone: 'play' }]);
  pose[0].y = -1;
  assert.deepEqual(head(), [{ x: 0.5, y: 0.5, zone: 'wait' }]);
  for (const id of ['hips', 'feet', 'center'] as const)
    assert.deepEqual(occupancy(result, zones, id).points, []);
  for (const point of pose) point.visibility = 0.5;
  assert.deepEqual(head(), []);
});

await test('profile views can use one hip while the torso requires shoulders as well', () => {
  const pose = visitor(0.75, 1);
  const result = { poses: [pose] };
  pose[23].visibility = 0.5;
  pose[24].y = 0.75;
  pose[11].y = 0.125;
  pose[12].y = 0.375;
  assert.deepEqual(occupancy(result, zones, 'center').points, [{ x: 0.75, y: 0.5, zone: 'play' }]);
  pose[11].y = -0.5;
  pose[12].x = Infinity;
  assert.deepEqual(occupancy(result, zones, 'center').points, []);
  assert.deepEqual(occupancy(result, zones, 'hips').points, [{ x: 0.75, y: 0.75, zone: 'play' }]);
  pose[24].x = 1.1;
  assert.deepEqual(occupancy(result, zones, 'hips').points, []);
});

await test('ceiling points are independent of pose landmarks and follow the same zone rules', () => {
  const poses = [visitor(0.8, 0.4)];
  const overhead = [
    { x: 0.501, y: 0.25 },
    { x: 0.5, y: 0.25 },
    { x: 0.7, y: 0.75 },
    { x: -0.1, y: 0.3 },
    { x: 0.7, y: 1.1 },
    { x: NaN, y: 0.3 },
  ];
  assert.deepEqual(occupancy({ poses }, zones, 'overhead').points, []);
  assert.deepEqual(occupancy({ overhead }, zones, 'head').points, []);
  assert.deepEqual(occupancy({ poses, overhead }, zones, 'overhead'), {
    count: 1,
    waiting: 1,
    points: [
      { x: 0.5, y: 0.25, zone: 'wait' },
      { x: 0.7, y: 0.75, zone: 'play' },
    ],
  });
  const result = occupancy({ overhead }, { wait: zones.wait, play: [] }, 'overhead');
  assert.equal(result.count, 0);
  assert.equal(result.points[1].zone, 'outside');
});
