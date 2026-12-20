import { MAX_VISITORS } from './presence-policy.ts';

// A fixed, downward-facing camera has no reliable view of faces or feet.
// Compare against the empty room, not the preceding frame, so standing still counts.
const calibrationFrames = 10;
const minArea = 0.006;

type Pixels = Uint8ClampedArray;
type Centre = { x: number; y: number; area: number };

// Most of the image is floor. Estimate global exposure changes with the median
// brightness shift so a person entering does not shift the reference.
function exposure(frame: Pixels, reference: Pixels, histogram: Uint32Array) {
  histogram.fill(0);
  for (let i = 0; i < frame.length; i += 4) {
    const shift =
      (frame[i] - reference[i] + 2 * (frame[i + 1] - reference[i + 1]) + frame[i + 2] - reference[i + 2]) >>
      2;
    histogram[255 + shift]++;
  }
  let remaining = frame.length / 8;
  for (let i = 0; i < histogram.length; i++) {
    remaining -= histogram[i];
    if (remaining <= 0) return i - 255;
  }
  return 0;
}

function foreground(frame: Pixels, reference: Pixels, mask: Uint8Array, shift: number) {
  let total = 0;
  for (let i = 0; i < mask.length; i++) {
    const j = 4 * i;
    const r = frame[j] - reference[j] - shift;
    const g = frame[j + 1] - reference[j + 1] - shift;
    const b = frame[j + 2] - reference[j + 2] - shift;
    const changed = r * r + g * g + b * b > 3 * 32 * 32;
    mask[i] = changed ? 1 : 0;
    total += mask[i];
  }
  return total / mask.length;
}

// Leave a one-pixel border clear for the connected-component scan.
function denoise(mask: Uint8Array, clean: Uint8Array, width: number, height: number) {
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      let neighbors = 0;
      for (let j = i - width; j <= i + width; j += width) neighbors += mask[j - 1] + mask[j] + mask[j + 1];
      clean[i] = neighbors >= 5 ? 1 : 0;
    }
  }
}

// Bridge small gaps in the silhouette, e.g. a belt the same colour as the floor.
function bridge(mask: Uint8Array, width: number, height: number) {
  function fill(start: number, step: number, count: number) {
    let last = -Infinity;
    for (let i = 0; i < count; i++) {
      const index = start + i * step;
      if (!mask[index]) continue;
      if (i - last <= 6) for (let gap = last + 1; gap < i; gap++) mask[start + gap * step] = 1;
      last = i;
    }
  }
  for (let y = 1; y < height - 1; y++) fill(y * width, 1, width);
  for (let x = 1; x < width - 1; x++) fill(x, width, height);
}

function centres(mask: Uint8Array, queue: Uint32Array, width: number, height: number) {
  const regions: Centre[] = [];
  const offsets = [-1, 1, -width, width];
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    queue[0] = i;
    mask[i] = 0;
    let area = 1;
    let sumX = 0,
      sumY = 0;
    let left = width,
      right = 0,
      top = height,
      bottom = 0;
    for (let cursor = 0; cursor < area; cursor++) {
      const pixel = queue[cursor];
      const x = pixel % width;
      const y = Math.floor(pixel / width);
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      sumX += x;
      sumY += y;
      for (const offset of offsets) {
        const next = pixel + offset;
        if (mask[next]) {
          mask[next] = 0;
          queue[area++] = next;
        }
      }
    }
    const w = right - left + 1;
    const h = bottom - top + 1;
    // Ignore isolated noise, narrow edges and scattered changes in a large box.
    if (area < mask.length * minArea || Math.max(w, h) > 4 * Math.min(w, h) || area < w * h * 0.25) continue;
    regions.push({ x: (sumX / area + 0.5) / width, y: (sumY / area + 0.5) / height, area });
  }
  return regions
    .sort((a, b) => b.area - a.area)
    .slice(0, MAX_VISITORS)
    .map(({ x, y }) => ({ x, y }));
}

export function createOverhead(width: number, height: number) {
  const size = width * height;
  const reference = new Uint8ClampedArray(size * 4);
  const histogram = new Uint32Array(511);
  const mask = new Uint8Array(size);
  const clean = new Uint8Array(size);
  const queue = new Uint32Array(size);
  let samples = 0;
  let previous: { x: number; y: number }[] = [];

  function scan(frame: Pixels) {
    if (frame.length !== reference.length) throw new Error('Dimensions de la caméra modifiées.');
    if (samples < calibrationFrames) {
      // Restart if the camera is still settling or someone crosses the scene.
      if (samples === 0 || foreground(frame, reference, mask, 0) > minArea) {
        reference.set(frame);
        samples = 1;
      } else {
        samples++;
        for (let i = 0; i < frame.length; i++) reference[i] += (frame[i] - reference[i]) / samples;
      }
      return [];
    }
    const shift = exposure(frame, reference, histogram);
    const fraction = foreground(frame, reference, mask, shift);
    if (fraction < minArea || fraction > 0.65) {
      previous = [];
      return [];
    }
    denoise(mask, clean, width, height);
    bridge(clean, width, height);
    const candidates = centres(clean, queue, width, height);
    // Require two observations. Reject single-frame shadows, compression artefacts
    // and isolated fragments without dropping stationary visitors.
    const confirmed = candidates.filter(p => {
      let nearest = -1;
      // A person can cross a narrow doorway in under a second. Allow for
      // skipped camera frames without confirming two regions from one.
      let radius = 0.4;
      for (const [index, q] of previous.entries()) {
        const distance = Math.hypot(p.x - q.x, p.y - q.y);
        if (distance < radius) {
          nearest = index;
          radius = distance;
        }
      }
      if (nearest === -1) return false;
      previous.splice(nearest, 1);
      return true;
    });
    previous = candidates;
    return confirmed;
  }

  return {
    scan,
    get ready() {
      return samples === calibrationFrames;
    },
  };
}
