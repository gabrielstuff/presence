import type {
  FaceDetectorOptions,
  FaceDetectorResult,
  FaceLandmarkerOptions,
  FaceLandmarkerResult,
  FilesetResolver,
  NormalizedLandmark,
  PoseLandmarkerOptions,
  PoseLandmarkerResult,
  WasmFileset,
} from '@mediapipe/tasks-vision';
import manifest from '../../package.json' with { type: 'json' };
import type { Delegate } from './detection-types.ts';
import {
  faceAngle,
  hasPresence,
  isModeId,
  modes,
  type DetectionResult,
  type Mode,
} from './presence-policy.ts';

export const VERSION = manifest.devDependencies['@mediapipe/tasks-vision'];
const base = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}`;
const models = 'https://storage.googleapis.com/mediapipe-models';

type Frame = HTMLVideoElement | ImageBitmap;

// Keep only the SDK surface the adapters use. A test can provide the tasks
// required by its mode without loading WASM or constructing a camera.
interface TaskFactory<Options, Output> {
  createFromOptions(
    files: WasmFileset,
    options: Options,
  ): Promise<{
    detectForVideo(frame: Frame, timestamp: number): Output;
    close(): void;
  }>;
}

interface Vision {
  FilesetResolver: Pick<typeof FilesetResolver, 'forVisionTasks'>;
  FaceDetector?: TaskFactory<FaceDetectorOptions, FaceDetectorResult>;
  PoseLandmarker?: TaskFactory<PoseLandmarkerOptions, Pick<PoseLandmarkerResult, 'landmarks'>>;
  FaceLandmarker?: TaskFactory<FaceLandmarkerOptions, FaceLandmarkerResult>;
}

interface Runner {
  detect(frame: Frame, timestamp: number, result: DetectionResult): void;
  close(): void;
}

function boundingBox(landmarks: NormalizedLandmark[], width: number, height: number) {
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

function createRunner(
  name: Mode['tasks'][number],
  mode: Mode,
  vision: Vision,
  files: WasmFileset,
  delegate: Delegate,
): Promise<Runner> {
  // Bind the task and its reader together so each reader receives exactly
  // its model's result type, even in a mixed face/body pipeline.
  async function bind<Options, Output>(
    factory: TaskFactory<Options, Output> | undefined,
    model: string,
    options: NoInfer<Options>,
    read: (output: Output, result: DetectionResult) => void,
  ): Promise<Runner> {
    if (!factory) throw new Error(`Tâche de détection indisponible : ${name}`);
    const task = await factory.createFromOptions(files, {
      ...options,
      runningMode: 'VIDEO',
      baseOptions: { delegate, modelAssetPath: `${models}/${model}` },
      ...(typeof document === 'undefined' && typeof OffscreenCanvas !== 'undefined'
        ? { canvas: new OffscreenCanvas(640, 480) }
        : {}),
    });
    return {
      detect(frame, timestamp, result) {
        read(task.detectForVideo(frame, timestamp), result);
      },
      close: () => task.close(),
    };
  }
  switch (name) {
    case 'faces':
      return bind(
        vision.FaceDetector,
        'face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite',
        { minDetectionConfidence: 0.6, ...mode.options?.faces },
        (output, result) => {
          result.faces = output.detections.map(face => ({ box: face.boundingBox }));
        },
      );
    case 'poses':
      return bind(
        vision.PoseLandmarker,
        'pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
        {
          numPoses: 1,
          minPoseDetectionConfidence: 0.6,
          minPosePresenceConfidence: 0.6,
          minTrackingConfidence: 0.5,
          outputSegmentationMasks: false,
          ...mode.options?.poses,
        },
        (output, result) => {
          result.poses = output.landmarks;
        },
      );
    case 'orientation':
      return bind(
        vision.FaceLandmarker,
        'face_landmarker/face_landmarker/float16/1/face_landmarker.task',
        {
          numFaces: 1,
          minFaceDetectionConfidence: 0.6,
          minFacePresenceConfidence: 0.6,
          minTrackingConfidence: 0.5,
          outputFacialTransformationMatrixes: true,
          outputFaceBlendshapes: false,
          ...mode.options?.orientation,
        },
        (output, result) => {
          const points = output.faceLandmarks[0];
          if (points?.length) result.faces = [{ box: boundingBox(points, result.width, result.height) }];
          result.orientationAngle = faceAngle(output.facialTransformationMatrixes?.[0]);
        },
      );
  }
}

// Software WebGL competes with the film for CPU time. In that case run
// inference directly in WASM. Keep the hardware path for unknown devices.
export function preferredDelegate(renderer: unknown): Delegate {
  return typeof renderer === 'string' && /swiftshader|llvmpipe|softpipe|software rasterizer/i.test(renderer)
    ? 'CPU'
    : 'GPU';
}

export async function createDetector(modeId: string, provided?: Vision, preferred: Delegate = 'GPU') {
  if (!isModeId(modeId)) throw Error(`Mode de détection inconnu : ${modeId}`);
  const vision: Vision = provided ?? (await import('@mediapipe/tasks-vision'));
  const files = await vision.FilesetResolver.forVisionTasks(`${base}/wasm`);
  const mode = modes[modeId];
  const fallback = preferred === 'CPU' ? 'GPU' : 'CPU';
  return build(mode, vision, files, preferred).catch(() => build(mode, vision, files, fallback));
}

async function build(mode: Mode, vision: Vision, files: WasmFileset, delegate: Delegate) {
  const runners: Runner[] = [];
  function close() {
    for (const runner of runners.splice(0).reverse()) runner.close();
  }

  try {
    for (const name of mode.tasks) {
      runners.push(await createRunner(name, mode, vision, files, delegate));
    }
  } catch (error) {
    close();
    throw error;
  }

  function detect(image: Frame, timestamp: number): DetectionResult {
    const start = performance.now();
    const result: DetectionResult = {
      faces: [],
      poses: [],
      width: 'videoWidth' in image ? image.videoWidth : image.width,
      height: 'videoHeight' in image ? image.videoHeight : image.height,
      found: false,
      inferenceMs: 0,
    };
    for (const runner of runners) {
      runner.detect(image, timestamp, result);
      result.found = hasPresence(result);
      if (result.found) break;
    }
    result.inferenceMs = performance.now() - start;
    return result;
  }

  return { delegate, close, detect };
}

export type Detector = Awaited<ReturnType<typeof createDetector>>;
