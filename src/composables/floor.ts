import { contains, validPolygon, type Point, type Polygon, type Zones } from './geometry.ts';

// Corners follow the perimeter: near left, near right, far right, far left.
// The screen is the zero plane. Distances are perpendicular to it along the floor.
export interface FloorCalibration {
  corners: Polygon;
  near: number;
  far: number;
  threshold: number;
  aspect: number;
}

function cross([x, y]: Point, [u, v]: Point, [a, b]: Point) {
  return (u - x) * (b - y) - (v - y) * (a - x);
}

function mix([x, y]: Point, [a, b]: Point, t: number): Point {
  return [x + t * (a - x), y + t * (b - y)];
}

export function validFloor(value: unknown): value is FloorCalibration {
  if (!value || typeof value !== 'object') return false;
  if (!('corners' in value && 'near' in value && 'far' in value && 'threshold' in value && 'aspect' in value))
    return false;
  const { corners, near, far, threshold, aspect } = value;
  if (
    typeof near !== 'number' ||
    typeof far !== 'number' ||
    typeof threshold !== 'number' ||
    typeof aspect !== 'number' ||
    !Number.isFinite(aspect) ||
    aspect <= 0 ||
    !(0 <= near && near < threshold && threshold < far && Number.isFinite(far))
  )
    return false;
  if (!validPolygon(corners) || corners.length !== 4) return false;
  const [a, b, c, d] = corners;
  // A folded or nearly flat quadrilateral cannot define a usable floor.
  return (
    a[0] < b[0] &&
    d[0] < c[0] &&
    a[1] > d[1] &&
    b[1] > c[1] &&
    corners.every((p, i) => cross(p, corners[(i + 1) % 4], corners[(i + 2) % 4]) < -0.001)
  );
}

export function sameFraming(floor: FloorCalibration, aspect: number) {
  return Math.abs(aspect / floor.aspect - 1) < 0.01;
}

export function mapFloor({ corners, near, far, threshold }: FloorCalibration) {
  const [a, b, c, d] = corners;
  // The diagonals of the real rectangle meet halfway along its depth.
  // Normalise the two projected lines there. Their ratio cancels perspective.
  const ac = cross(b, d, a);
  const mid = mix(a, c, ac / (ac - cross(b, d, c)));
  const atNear = cross(a, b, mid);
  const atFar = cross(d, c, mid);
  const fromNear = (p: Point) => cross(a, b, p) / atNear;
  const fromFar = (p: Point) => cross(d, c, p) / atFar;

  function distance(point: { x: number; y: number }) {
    if (!contains(corners, point)) return undefined;
    const p: Point = [point.x, point.y];
    const u = fromNear(p);
    const fraction = Math.max(0, Math.min(1, u / (u + fromFar(p))));
    return near + (far - near) * fraction;
  }

  function boundary(start: Point, end: Point) {
    const u = ((threshold - near) / (far - near)) * fromFar(start);
    const v = ((far - threshold) / (far - near)) * fromNear(end);
    return mix(start, end, u / (u + v));
  }

  const left = boundary(a, d);
  const right = boundary(b, c);
  const zones: Zones = { wait: [left, right, c, d], play: [a, b, right, left] };
  return { zones, distance };
}
