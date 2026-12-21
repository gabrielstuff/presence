import type { Config } from './config.ts';
import { modes, occupancy, qualifies, type DetectionResult } from './presence-policy.ts';

const MAX_INFERENCE_MS = 1000;
const CAMERA_TIMEOUT_MS = 1200;
const STABILITY_RADIUS = 0.1; // Fraction of camera height, on both axes.

type Sample = { at: number; points: ReturnType<typeof occupancy>['points'] };

// All timestamps are in the same monotonic clock, measured at capture.
// Hold through short misses, but never through an interrupted camera feed.
export class Presence {
  result: DetectionResult | null = null;
  capturedAt = -Infinity;
  private lastSeen = -Infinity;
  private samples: Sample[] = [];

  reset() {
    this.result = null;
    this.capturedAt = -Infinity;
    this.lastSeen = -Infinity;
    this.samples.length = 0;
  }

  stale(now: number) {
    return now - this.capturedAt > CAMERA_TIMEOUT_MS;
  }

  private stable(result: DetectionResult, durationMs: number) {
    const points = result.occupancy?.points.filter(point => point.zone === 'play');
    if (!points?.length) return false;
    const cutoff = this.capturedAt - durationMs;
    const samples = this.samples;
    samples.push({ at: this.capturedAt, points });
    // Keep the capture at or immediately before the start of the window.
    while (samples.length > 1 && samples[1].at <= cutoff) samples.shift();
    const first = samples[0];
    if (first.at > cutoff) return false;

    // A fixed origin prevents successive small steps from counting as a stop.
    // Pose order may change between captures, especially in a group.
    const aspect = result.width / result.height;
    return first.points.some(origin =>
      samples.every(sample =>
        sample.points.some(
          p => Math.hypot((p.x - origin.x) * aspect, p.y - origin.y) <= STABILITY_RADIUS,
        ),
      ),
    );
  }

  observe(result: DetectionResult, capturedAt: number, now: number, config: Config) {
    if (capturedAt <= this.capturedAt) return;
    if (now - capturedAt > MAX_INFERENCE_MS) {
      this.reset();
      return;
    }
    // Measure gaps between captures, without adding the current inference time.
    if (this.stale(capturedAt)) this.reset();
    const consecutive = this.present(capturedAt, 0);
    if (this.stale(now)) this.lastSeen = -Infinity;
    const { mode, settings } = config;
    const zoned = modes[mode].usesZones;
    if (zoned) {
      result.occupancy = occupancy(result, config, settings.anchor, result.width / result.height);
      result.found = result.occupancy.count > 0;
    }
    // After a miss, the pause delay may have expired during inference.
    const active = consecutive || this.present(now, settings.pause * 1000);
    this.result = result;
    this.capturedAt = capturedAt;
    if (!qualifies(result, mode, settings.angle)) {
      this.samples.length = 0;
      return;
    }
    // Once playback starts, only the usual absence delay ends the visit.
    if (zoned && !active && settings.stability > 0 && !this.stable(result, settings.stability * 1000))
      return;
    this.samples.length = 0;
    this.lastSeen = capturedAt;
  }

  present(now: number, delayMs: number) {
    if (this.stale(now)) return false;
    // With zero grace, a positive frame stays valid until the first miss.
    return this.lastSeen === this.capturedAt || now - this.lastSeen < delayMs;
  }
}
