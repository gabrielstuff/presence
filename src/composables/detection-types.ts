import type { DetectionResult, ModeId } from './presence-policy.ts';

// The main thread transfers the bitmap. The worker always releases it after detection.
export type WorkerRequest =
  { type: 'init'; mode: ModeId } | { type: 'frame'; bitmap: ImageBitmap; timestamp: number };

export type Delegate = 'GPU' | 'CPU';
export type WorkerSuccess = { type: 'ready'; delegate: Delegate } | ({ type: 'result' } & DetectionResult);
export type WorkerResponse = WorkerSuccess | { type: 'error'; message: string };

export interface DetectionEngine {
  readonly backend: string;
  readonly calibrated?: boolean;
  recalibrate?(): void;
  detect(
    video: HTMLVideoElement,
    timestamp: number,
  ): DetectionResult | null | Promise<DetectionResult | null>;
}
