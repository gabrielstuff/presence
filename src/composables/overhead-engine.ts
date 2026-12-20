import type { DetectionEngine } from './detection-types.ts';
import { createOverhead } from './overhead.ts';

// Bound both the camera readback and the per-frame work on mobile devices.
const longEdge = 160;

export function createOverheadEngine(): DetectionEngine {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true, alpha: false });
  if (!context) throw new Error('Analyse de la vue verticale indisponible.');
  let detector: ReturnType<typeof createOverhead> | undefined;
  let width = 0;
  let height = 0;

  return {
    backend: 'Plafond · silhouettes',
    get calibrated() {
      return detector?.ready ?? false;
    },
    recalibrate() {
      detector = undefined;
    },
    detect(video) {
      const start = performance.now();
      if (!detector || width !== video.videoWidth || height !== video.videoHeight) {
        width = video.videoWidth;
        height = video.videoHeight;
        if (!width || !height) return null;
        const ratio = longEdge / Math.max(width, height);
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
        detector = createOverhead(canvas.width, canvas.height);
      }
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const frame = context.getImageData(0, 0, canvas.width, canvas.height);
      const overhead = detector.scan(frame.data);
      return {
        width,
        height,
        overhead,
        faces: [],
        poses: [],
        found: overhead.length > 0,
        inferenceMs: performance.now() - start,
      };
    },
  };
}
