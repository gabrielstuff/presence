import { qualifies } from './presence-policy.mjs';

const MAX_INFERENCE_MS = 1000;
const CAMERA_TIMEOUT_MS = 1200;

// All timestamps are in the same monotonic clock, measured at capture.
// Hold through short misses, but never through an interrupted camera feed.
export class Presence {
  constructor() {
    this.reset();
  }

  reset() {
    this.result = null;
    this.capturedAt = -Infinity;
    this.lastSeen = -Infinity;
  }

  stale(now) {
    return now - this.capturedAt > CAMERA_TIMEOUT_MS;
  }

  observe(result, capturedAt, now, mode, tolerance) {
    if (capturedAt <= this.capturedAt) return;
    if (this.stale(now)) this.lastSeen = -Infinity;
    if (now - capturedAt > MAX_INFERENCE_MS) {
      this.reset();
      return;
    }
    this.result = result;
    this.capturedAt = capturedAt;
    if (qualifies(result, mode, tolerance)) this.lastSeen = capturedAt;
  }

  present(now, delayMs) {
    if (this.stale(now)) return false;
    // With zero grace, a positive frame stays valid until the first miss.
    return this.lastSeen === this.capturedAt || now - this.lastSeen < delayMs;
  }
}
