import assert from 'node:assert/strict';
import test from 'node:test';
import { createDetector, preferredDelegate } from '../src/composables/detector.ts';
import { defaultMode, faceAngle, modes, qualifies, type Mode } from '../src/composables/presence-policy.ts';

function rotation(deg: number, axis: 'yaw' | 'pitch' | 'roll', scale = 1) {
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

await test('yaw and pitch determine the angle regardless of scale, translation or roll', () => {
  for (const axis of ['yaw', 'pitch'] as const) {
    for (const angle of [-70, -25, 0, 25, 70]) {
      const observed = faceAngle(rotation(angle, axis, 2));
      assert.ok(observed !== null && Math.abs(observed - Math.abs(angle)) < 1e-6);
    }
  }
  assert.equal(faceAngle(rotation(45, 'roll')), 0);
  assert.equal(faceAngle(null), null);
  for (const value of [0, NaN, Infinity]) {
    const data = Array.from({ length: 16 }, () => value);
    assert.equal(faceAngle({ rows: 4, columns: 4, data }), null);
  }
});

await test('only a face with a valid angle up to the tolerance qualifies on mobile', () => {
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

const fileset = { forVisionTasks: async () => ({ wasmLoaderPath: '', wasmBinaryPath: '' }) };
const image: ImageBitmap = { width: 640, height: 480, close() {} };
const landmark = { x: 0.5, y: 0.5, z: 0, visibility: 1 };

function task<T>(detectForVideo: () => T) {
  return { createFromOptions: async () => ({ detectForVideo, close() {} }) };
}

await test('a face skips pose detection, otherwise five visible landmarks are required', async () => {
  let faceVisible = true;
  const points = Array.from({ length: 4 }, () => landmark);
  points.push({ ...landmark, visibility: 0.5 });
  const detector = await createDetector(defaultMode(false), {
    FilesetResolver: fileset,
    FaceDetector: task(() => ({ detections: faceVisible ? [{ categories: [], keypoints: [] }] : [] })),
    PoseLandmarker: task(() => {
      assert.equal(faceVisible, false);
      return { landmarks: [points] };
    }),
  });
  assert.equal(detector.detect(image, 0).found, true);
  faceVisible = false;
  assert.equal(detector.detect(image, 1).found, false);
  points.push({ ...landmark, visibility: 0.6 });
  assert.equal(detector.detect(image, 2).found, true);
  detector.close();
});

await test('removing the mobile mode falls back to a valid mode and a new combination works', async t => {
  const registry: Record<string, Mode> = modes;
  const previous = defaultMode(true);
  const original = modes[previous];
  t.after(() => {
    modes[previous] = original;
    delete registry.poseFirst;
  });
  delete registry[previous];
  assert.ok(modes[defaultMode(true)]);
  await assert.rejects(createDetector(previous), /inconnu/);

  registry.poseFirst = { label: 'Test', hint: '', tasks: ['poses', 'faces'], defaultFor: 'mobile' };
  const id = defaultMode(true);
  const detector = await createDetector(id, {
    FilesetResolver: fileset,
    PoseLandmarker: task(() => ({ landmarks: [Array.from({ length: 5 }, () => landmark)] })),
    FaceDetector: task(() => assert.fail('the first step already found a body')),
  });
  assert.equal(qualifies(detector.detect(image, 0), id), true);
  detector.close();
});

await test('both GPU and CPU release the first task if the second fails to load', async () => {
  const closed: string[] = [];
  await assert.rejects(
    createDetector('both', {
      FilesetResolver: fileset,
      FaceDetector: {
        async createFromOptions(_, { baseOptions }) {
          const delegate = baseOptions?.delegate;
          assert.ok(delegate);
          return { detectForVideo: () => ({ detections: [] }), close: () => closed.push(delegate) };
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

await test('software WebGL prefers CPU inference, while hardware and undisclosed renderers prefer GPU', () => {
  for (const renderer of [
    'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))',
    'llvmpipe (LLVM 17.0.6)',
    'Softpipe',
  ]) {
    assert.equal(preferredDelegate(renderer), 'CPU');
  }
  for (const renderer of [null, undefined, 'Apple GPU', 'ANGLE (Intel, Iris Xe Graphics)']) {
    assert.equal(preferredDelegate(renderer), 'GPU');
  }
});

await test('software rendering falls back to GPU if the CPU task fails to initialize', async () => {
  const tried: string[] = [];
  const detector = await createDetector(
    'face',
    {
      FilesetResolver: fileset,
      FaceDetector: {
        async createFromOptions(_files, options) {
          const delegate = options.baseOptions?.delegate;
          assert.ok(delegate);
          tried.push(delegate);
          if (delegate === 'CPU') throw new Error('CPU unavailable');
          return { detectForVideo: () => ({ detections: [] }), close() {} };
        },
      },
    },
    'CPU',
  );
  assert.deepEqual(tried, ['CPU', 'GPU']);
  assert.equal(detector.delegate, 'GPU');
  detector.close();
});
