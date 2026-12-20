import assert from 'node:assert/strict';
import { faceAngle, qualifies } from '../dist/presence-policy.mjs';
function rotation(deg, axis = 'yaw', scale = 1) {
  const a = (deg * Math.PI) / 180,
    c = Math.cos(a) * scale,
    s = Math.sin(a) * scale;
  return {
    rows: 4,
    columns: 4,
    data:
      axis === 'yaw'
        ? [c, 0, -s, 0, 0, scale, 0, 0, s, 0, c, 0, 12, 40, -70, 1]
        : axis === 'pitch'
          ? [scale, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]
          : [c, s, 0, 0, -s, c, 0, 0, 0, 0, scale, 0, 0, 0, 0, 1],
  };
}
for (const axis of ['yaw', 'pitch'])
  for (const angle of [-70, -25, 0, 25, 70])
    assert.ok(Math.abs(faceAngle(rotation(angle, axis, 2)) - Math.abs(angle)) < 1e-6);
assert.equal(faceAngle(rotation(45, 'roll')), 0);
assert.equal(faceAngle(null), null);
assert.equal(faceAngle({ rows: 4, columns: 4, data: Array(16).fill(0) }), null);
assert.equal(faceAngle({ rows: 4, columns: 4, data: Array(16).fill(NaN) }), null);
for (const angle of [0, 24, 25])
  assert.equal(qualifies({ found: true, faces: [{}], orientationAngle: angle }, 'facing', 25), true);
for (const angle of [25.1, 50, null, NaN])
  assert.equal(qualifies({ found: true, faces: [{}], orientationAngle: angle }, 'facing', 25), false);
assert.equal(qualifies({ found: true, faces: [], orientationAngle: 0 }, 'facing', 25), false);
assert.equal(qualifies({ found: true, faces: [], poses: [[]] }, 'both', 25), true);
assert.equal(qualifies({ found: false }, 'both', 25), false);
console.log('PASS orientation, yaw/pitch, roll, scale, malformed matrices, threshold and desktop presence');
