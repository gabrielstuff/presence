import assert from 'node:assert/strict';
import test from 'node:test';
import { createDetector } from '../dist/detector.js';
import { defaultMode, faceAngle, modes, qualifies } from '../dist/presence-policy.mjs';

function rotation(deg, axis, scale = 1) {
  const angle = (deg * Math.PI) / 180;
  const c = Math.cos(angle) * scale,
    s = Math.sin(angle) * scale;
  const matrices = {
    yaw: [c, 0, -s, 0, 0, scale, 0, 0, s, 0, c, 0, 12, 40, -70, 1],
    pitch: [scale, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1],
    roll: [c, s, 0, 0, -s, c, 0, 0, 0, 0, scale, 0, 0, 0, 0, 1],
  };
  return { rows: 4, columns: 4, data: matrices[axis] };
}

test('yaw and pitch determine the angle regardless of scale, translation or roll', () => {
  for (const axis of ['yaw', 'pitch']) {
    for (const angle of [-70, -25, 0, 25, 70]) {
      assert.ok(Math.abs(faceAngle(rotation(angle, axis, 2)) - Math.abs(angle)) < 1e-6);
    }
  }
  assert.equal(faceAngle(rotation(45, 'roll')), 0);
  assert.equal(faceAngle(null), null);
  for (const value of [0, NaN, Infinity]) {
    assert.equal(faceAngle({ rows: 4, columns: 4, data: Array(16).fill(value) }), null);
  }
});

test('only a face with a valid angle up to the tolerance qualifies on mobile', () => {
  const face = { found: true, faces: [{}] };
  for (const orientationAngle of [0, 24, 25]) {
    assert.equal(qualifies({ ...face, orientationAngle }, 'facing', 25), true);
  }
  for (const orientationAngle of [25.1, 50, null, NaN]) {
    assert.equal(qualifies({ ...face, orientationAngle }, 'facing', 25), false);
  }
  const body = { found: true, faces: [], poses: [[]], orientationAngle: 0 };
  assert.equal(qualifies(body, 'facing', 25), false);
  assert.equal(qualifies(body, 'both', 25), true);
  assert.equal(qualifies({ found: false }, 'both', 25), false);
});

const fileset = { forVisionTasks: () => ({}) };
const image = { width: 640, height: 480 };

function task(detectForVideo) {
  return { createFromOptions: () => ({ detectForVideo, close() {} }) };
}

test('a face skips pose detection, otherwise five visible landmarks are required', async () => {
  let faceVisible = true;
  const points = Array(4).fill({ visibility: 1 });
  points.push({ visibility: 0.5 });
  const detector = await createDetector(defaultMode(false), {
    FilesetResolver: fileset,
    FaceDetector: task(() => ({ detections: faceVisible ? [{ categories: [] }] : [] })),
    PoseLandmarker: task(() => {
      assert.equal(faceVisible, false);
      return { landmarks: [points] };
    }),
  });
  assert.equal(detector.detect(image, 0).found, true);
  faceVisible = false;
  assert.equal(detector.detect(image, 1).found, false);
  points.push({ visibility: 0.6 });
  assert.equal(detector.detect(image, 2).found, true);
  detector.close();
});

test('removing the mobile mode falls back to a valid mode and a new combination works', async t => {
  const previous = defaultMode(true);
  const original = modes[previous];
  t.after(() => {
    modes[previous] = original;
    delete modes.poseFirst;
  });
  delete modes[previous];
  assert.ok(modes[defaultMode(true)]);
  await assert.rejects(createDetector(previous), /inconnu/);

  modes.poseFirst = { tasks: ['poses', 'faces'], defaultFor: 'mobile' };
  const id = defaultMode(true);
  const detector = await createDetector(id, {
    FilesetResolver: fileset,
    PoseLandmarker: task(() => ({ landmarks: [Array(5).fill({ visibility: 1 })] })),
    FaceDetector: task(() => assert.fail('the first step already found a body')),
  });
  assert.equal(qualifies(detector.detect(image, 0), id), true);
  detector.close();
});

test('both GPU and CPU release the first task if the second fails to load', async () => {
  const closed = [];
  await assert.rejects(
    createDetector('both', {
      FilesetResolver: fileset,
      FaceDetector: {
        createFromOptions(_, { baseOptions }) {
          return { close: () => closed.push(baseOptions.delegate) };
        },
      },
      PoseLandmarker: {
        createFromOptions() {
          throw Error('model unavailable');
        },
      },
    }),
    /model unavailable/,
  );
  assert.deepEqual(closed, ['GPU', 'CPU']);
});
