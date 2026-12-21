import test from 'node:test';
import assert from 'node:assert/strict';
import { Presence } from '../src/composables/presence.ts';
import { defaults } from '../src/composables/config.ts';
import type { DetectionResult } from '../src/composables/presence-policy.ts';

const empty: DetectionResult = {
  width: 640,
  height: 480,
  faces: [],
  poses: [],
  inferenceMs: 1,
  found: false,
};
const person: DetectionResult = { ...empty, faces: [{}], found: true };
const desktop = defaults('both');

function installation() {
  const config = defaults('installation');
  config.settings.anchor = 'overhead';
  config.play = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ];
  config.wait = [
    [0, 0],
    [0.2, 0],
    [0.2, 1],
    [0, 1],
  ];
  const presence = new Presence();
  function scan(at: number, ...xs: number[]) {
    const overhead = xs.map(x => ({ x, y: 0.5 }));
    presence.observe({ ...empty, overhead }, at, at, config);
    return presence.present(at, config.settings.pause * 1000);
  }
  return { config, presence, scan };
}

await test('a moving point must stop for the full duration, even with irregular captures', () => {
  const { scan, presence } = installation();
  // Each step is inside the radius, but the whole crossing is not.
  for (let n = 0; n <= 10; n++) assert.equal(scan(n * 200, 0.25 + 0.05 * n), false);
  assert.equal(presence.result?.occupancy?.count, 1);
  assert.equal(scan(2200, 0.77), false);
  assert.equal(scan(2510, 0.77), false);
  assert.equal(scan(2799, 0.77), false);
  assert.equal(scan(3001, 0.77), true);
  assert.equal(scan(3200, 0.3), true);
  assert.equal(scan(3500), true);
  assert.equal(scan(3800, 0.6), true);
  assert.equal(scan(4600), false);
  assert.equal(scan(4800, 0.6), false);
});

await test('slow analyses preserve a continuous sequence of fresh captures', () => {
  const { config, presence } = installation();
  const result = { ...empty, overhead: [{ x: 0.6, y: 0.5 }] };
  // Each response arrives 1300 ms after the preceding capture, but frames
  // are just 660 ms apart and every inference takes less than a second.
  for (const at of [0, 660, 1320, 1980, 2640]) {
    presence.observe({ ...result }, at, at + 640, config);
    assert.equal(presence.present(at + 640, 800), at >= 1000);
  }
  assert.equal(presence.present(4000, 800), false);
  presence.observe({ ...result }, 4100, 4740, config);
  assert.equal(presence.present(4740, 800), false);
});

await test('a detection returned after the pause must start a new stability check', () => {
  const { scan, config, presence } = installation();
  assert.equal(scan(0, 0.6), false);
  assert.equal(scan(500, 0.6), false);
  assert.equal(scan(1000, 0.6), true);
  assert.equal(scan(1300), true);
  assert.equal(presence.present(1800, 800), false);
  presence.observe({ ...empty, overhead: [{ x: 0.4, y: 0.5 }] }, 1700, 1900, config);
  assert.equal(presence.present(1900, 800), false);
  assert.equal(scan(2100, 0.4), false);
  assert.equal(scan(2700, 0.4), true);
});

await test('one stable point suffices despite reordering and a moving neighbour', () => {
  const { scan, presence } = installation();
  assert.equal(scan(0, 0.3, 0.8), false);
  assert.equal(scan(300, 0.82, 0.45), false);
  assert.equal(scan(700, 0.62, 0.78), false);
  assert.equal(scan(1000, 0.83), true);
  presence.reset();
  assert.equal(scan(1200, 0.83), false);
});

await test('alternating visitors, waiting, misses, resets and outages cannot complete a stop', () => {
  const { scan, presence } = installation();
  for (let n = 0; n < 8; n++) assert.equal(scan(n * 200, n % 2 ? 0.35 : 0.8), false);
  assert.equal(scan(1600, 0.8), false);
  assert.equal(scan(1900, 0.1), false);
  assert.equal(scan(2400, 0.8), false);
  assert.equal(scan(2700), false);
  assert.equal(scan(3400, 0.8), false);
  assert.equal(scan(3900, 0.8), false);
  presence.reset();
  assert.equal(scan(4400, 0.8), false);
  assert.equal(scan(5700, 0.8), false);
});

await test('stability uses image height on both axes and zero restores immediate playback', () => {
  const { scan, config } = installation();
  config.settings.stability = 0.3;
  assert.equal(scan(0, 0.5), false);
  assert.equal(scan(300, 0.59), false); // 57.6 px horizontally exceeds the 48 px radius.
  assert.equal(scan(600, 0.58), true);
  const immediate = installation();
  immediate.config.settings.stability = 0;
  immediate.config.settings.pause = 0;
  assert.equal(immediate.scan(0, 0.1), false);
  assert.equal(immediate.scan(200, 0.45), true);
  assert.equal(immediate.scan(400), false);
});

await test('zero grace holds a positive frame until the next miss', () => {
  const presence = new Presence();
  assert.equal(presence.present(0, 0), false);
  presence.observe(person, 10, 70, desktop);
  assert.equal(presence.present(120, 0), true);
  presence.observe(empty, 150, 180, desktop);
  assert.equal(presence.present(180, 0), false);
});

await test('grace is measured from the positive capture, not the response or the last miss', () => {
  const presence = new Presence();
  presence.observe(person, 100, 250, desktop);
  presence.observe(empty, 500, 530, desktop);
  assert.equal(presence.present(899, 800), true);
  assert.equal(presence.present(900, 800), false);
  presence.observe(person, 950, 1000, desktop);
  assert.equal(presence.present(1000, 800), true);
  presence.reset();
  assert.equal(presence.present(1001, 800), false);
});

await test('a stalled feed or stale inference cancels even a long grace', () => {
  const presence = new Presence();
  presence.observe(person, 0, 100, desktop);
  assert.equal(presence.present(1300, 3000), false);
  presence.observe(empty, 1400, 1440, desktop);
  assert.equal(presence.present(1441, 3000), false);
  presence.observe(person, 1500, 2600, desktop);
  assert.equal(presence.present(2601, 3000), false);
});
