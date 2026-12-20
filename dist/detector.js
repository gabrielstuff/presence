import { faceAngle } from './presence-policy.mjs';
export const VERSION = '1.2.3';
const base = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}`;
export async function createDetector(mode) {
  const { FilesetResolver, FaceDetector, FaceLandmarker, PoseLandmarker } = await import(
    `${base}/vision_bundle.mjs`
  );
  const files = await FilesetResolver.forVisionTasks(`${base}/wasm`);
  let face,
    body,
    orientedFace,
    delegate = 'GPU';
  async function build(engine) {
    const common = () => ({
      runningMode: 'VIDEO',
      ...(typeof document === 'undefined' ? { canvas: new OffscreenCanvas(640, 480) } : {}),
    });
    if (mode === 'facing')
      orientedFace = await FaceLandmarker.createFromOptions(files, {
        ...common(),
        baseOptions: {
          delegate: engine,
          modelAssetPath:
            'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
        },
        numFaces: 1,
        minFaceDetectionConfidence: 0.6,
        minFacePresenceConfidence: 0.6,
        minTrackingConfidence: 0.5,
        outputFacialTransformationMatrixes: true,
        outputFaceBlendshapes: false,
      });
    if (mode !== 'body' && mode !== 'facing')
      face = await FaceDetector.createFromOptions(files, {
        ...common(),
        baseOptions: {
          delegate: engine,
          modelAssetPath:
            'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite',
        },
        minDetectionConfidence: 0.6,
      });
    if (mode === 'body' || mode === 'both')
      body = await PoseLandmarker.createFromOptions(files, {
        ...common(),
        baseOptions: {
          delegate: engine,
          modelAssetPath:
            'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
        },
        numPoses: 1,
        minPoseDetectionConfidence: 0.6,
        minPosePresenceConfidence: 0.6,
        minTrackingConfidence: 0.5,
        outputSegmentationMasks: false,
      });
  }
  function close() {
    face?.close();
    body?.close();
    orientedFace?.close();
    face = body = orientedFace = null;
  }
  try {
    await build('GPU');
  } catch {
    close();
    delegate = 'CPU';
    await build('CPU');
  }
  return {
    delegate,
    close,
    detect(image, timestamp) {
      const start = performance.now();
      const width = image.width || image.videoWidth,
        height = image.height || image.videoHeight;
      if (orientedFace) {
        const output = orientedFace.detectForVideo(image, timestamp);
        const landmarks = output.faceLandmarks[0];
        const orientationAngle = faceAngle(output.facialTransformationMatrixes[0]);
        const faces = [];
        if (landmarks) {
          const xs = landmarks.map(p => p.x),
            ys = landmarks.map(p => p.y),
            x = Math.min(...xs),
            y = Math.min(...ys);
          faces.push({
            box: {
              originX: x * width,
              originY: y * height,
              width: (Math.max(...xs) - x) * width,
              height: (Math.max(...ys) - y) * height,
            },
          });
        }
        return {
          found: faces.length > 0,
          faces,
          poses: [],
          orientationAngle,
          inferenceMs: performance.now() - start,
          delegate,
          width,
          height,
        };
      }
      const faces = face?.detectForVideo(image, timestamp).detections ?? [];
      // A face already establishes presence; skip the more expensive pose pass.
      const poses = faces.length ? [] : (body?.detectForVideo(image, timestamp).landmarks ?? []);
      const found = faces.length > 0 || poses.some(p => p.filter(l => (l.visibility ?? 0) > 0.5).length >= 5);
      return {
        found,
        faces: faces.map(f => ({ box: f.boundingBox, score: f.categories[0]?.score ?? 0 })),
        poses,
        inferenceMs: performance.now() - start,
        delegate,
        width: image.width || image.videoWidth,
        height: image.height || image.videoHeight,
      };
    },
  };
}
