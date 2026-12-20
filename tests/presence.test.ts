import test from 'node:test';
import assert from 'node:assert/strict';
import { Presence } from '../src/composables/presence.ts';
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

await test('zero grace holds a positive frame until the next miss', () => {
  const presence = new Presence();
  assert.equal(presence.present(0, 0), false);
  presence.observe(person, 10, 70, 'both');
  assert.equal(presence.present(120, 0), true);
  presence.observe(empty, 150, 180, 'both');
  assert.equal(presence.present(180, 0), false);
});

await test('grace is measured from the positive capture, not the response or the last miss', () => {
  const presence = new Presence();
  presence.observe(person, 100, 250, 'both');
  presence.observe(empty, 500, 530, 'both');
  assert.equal(presence.present(899, 800), true);
  assert.equal(presence.present(900, 800), false);
  presence.observe(person, 950, 1000, 'both');
  assert.equal(presence.present(1000, 800), true);
  presence.reset();
  assert.equal(presence.present(1001, 800), false);
});

await test('a stalled feed or stale inference cancels even a long grace', () => {
  const presence = new Presence();
  presence.observe(person, 0, 100, 'both');
  assert.equal(presence.present(1300, 3000), false);
  presence.observe(empty, 1400, 1440, 'both');
  assert.equal(presence.present(1441, 3000), false);
  presence.observe(person, 1500, 2600, 'both');
  assert.equal(presence.present(2601, 3000), false);
});
