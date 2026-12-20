import { faceAngle, hasPresence, modes } from './presence-policy.mjs';

export const VERSION = '1.5.0';
const base = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}`;
const models = 'https://storage.googleapis.com/mediapipe-models';

function boundingBox(landmarks, width, height) {
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  for (const { x, y } of landmarks) {
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x);
    bottom = Math.max(bottom, y);
  }
  return {
    originX: left * width,
    originY: top * height,
    width: (right - left) * width,
    height: (bottom - top) * height,
  };
}

const tasks = {
  faces: {
    type: 'FaceDetector',
    model: 'face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite',
    options: { minDetectionConfidence: 0.6 },
    read(output, result) {
      result.faces = output.detections.map(face => ({ box: face.boundingBox }));
    },
  },
  poses: {
    type: 'PoseLandmarker',
    model: 'pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
    options: {
      numPoses: 1,
      minPoseDetectionConfidence: 0.6,
      minPosePresenceConfidence: 0.6,
      minTrackingConfidence: 0.5,
      outputSegmentationMasks: false,
    },
    read(output, result) {
      result.poses = output.landmarks;
    },
  },
  orientation: {
    type: 'FaceLandmarker',
    model: 'face_landmarker/face_landmarker/float16/1/face_landmarker.task',
    options: {
      numFaces: 1,
      minFaceDetectionConfidence: 0.6,
      minFacePresenceConfidence: 0.6,
      minTrackingConfidence: 0.5,
      outputFacialTransformationMatrixes: true,
      outputFaceBlendshapes: false,
    },
    read(output, result) {
      const points = output.faceLandmarks[0];
      if (points?.length) {
        result.faces = [{ box: boundingBox(points, result.width, result.height) }];
      }
      result.orientationAngle = faceAngle(output.facialTransformationMatrixes?.[0]);
    },
  },
};

export async function createDetector(modeId, vision) {
  if (!Object.hasOwn(modes, modeId)) throw Error(`Mode de détection inconnu : ${modeId}`);
  vision ??= await import(/* @vite-ignore */ `${base}/vision_bundle.mjs`);
  const files = await vision.FilesetResolver.forVisionTasks(`${base}/wasm`);
  const mode = modes[modeId];
  const steps = mode.tasks.map(key => ({
    ...tasks[key],
    options: { ...tasks[key].options, ...mode.options?.[key] },
  }));
  return build(steps, vision, files, 'GPU').catch(() => build(steps, vision, files, 'CPU'));
}

async function build(steps, vision, files, delegate) {
  const runners = [];

  function close() {
    while (runners.length) runners.pop().task.close();
  }

  try {
    for (const { type, model, options, read } of steps) {
      const task = await vision[type].createFromOptions(files, {
        ...options,
        runningMode: 'VIDEO',
        baseOptions: { delegate, modelAssetPath: `${models}/${model}` },
        ...(typeof document === 'undefined' && typeof OffscreenCanvas !== 'undefined'
          ? { canvas: new OffscreenCanvas(640, 480) }
          : {}),
      });
      runners.push({ task, read });
    }
  } catch (error) {
    close();
    throw error;
  }

  function detect(image, timestamp) {
    const start = performance.now();
    const result = {
      faces: [],
      poses: [],
      width: image.videoWidth || image.width,
      height: image.videoHeight || image.height,
    };
    for (const { task, read } of runners) {
      read(task.detectForVideo(image, timestamp), result);
      result.found = hasPresence(result);
      if (result.found) break;
    }
    result.inferenceMs = performance.now() - start;
    return result;
  }

  return { delegate, close, detect };
}
