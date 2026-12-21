export type Point = [number, number];
export type Polygon = Point[];
export const zoneNames = ['wait', 'play'] as const;
export type Zones = Record<(typeof zoneNames)[number], Polygon>;

export const MAX_POINTS = 24;
const MIN_AREA = 0.005; // Half a percent of the camera frame.

function coordinate(n: unknown) {
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1;
}

function inFrame(point: unknown): point is Point {
  return Array.isArray(point) && point.length === 2 && coordinate(point[0]) && coordinate(point[1]);
}

function allInFrame(points: unknown[]): points is Polygon {
  for (const point of points) if (!inFrame(point)) return false;
  return true;
}

function side([x, y]: Point, [u, v]: Point, [a, b]: Point) {
  const cross = (u - x) * (b - y) - (v - y) * (a - x);
  return Math.abs(cross) < 1e-10 ? 0 : Math.sign(cross);
}

// Non-neighbouring edges must neither cross nor touch, including collinear overlaps.
function intersect(a: Point, b: Point, c: Point, d: Point) {
  for (const axis of [0, 1]) {
    if (
      Math.max(a[axis], b[axis]) < Math.min(c[axis], d[axis]) ||
      Math.max(c[axis], d[axis]) < Math.min(a[axis], b[axis])
    )
      return false;
  }
  return side(a, b, c) * side(a, b, d) <= 0 && side(c, d, a) * side(c, d, b) <= 0;
}

export function polygonError(points: unknown) {
  if (!Array.isArray(points) || points.length < 3 || points.length > MAX_POINTS) return 'count';
  const n = points.length;
  if (!allInFrame(points)) return 'bounds';
  for (let i = 0; i < n; i++) {
    const [x, y] = points[i],
      [u, v] = points[(i + 1) % n];
    if (x === u && y === v) return 'duplicate';
  }
  let twiceArea = 0;
  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    twiceArea += a[0] * b[1] - a[1] * b[0];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (intersect(a, b, points[j], points[(j + 1) % n])) return 'crossing';
    }
  }
  // A translation can introduce rounding error in each edge's area term.
  return Math.abs(twiceArea) + n * Number.EPSILON < 2 * MIN_AREA ? 'area' : null;
}

export function validPolygon(points: unknown): points is Polygon {
  return polygonError(points) === null;
}

// Constrain the displacement once for the whole contour. Clamping vertices
// independently would flatten the polygon at the edges of the camera.
export function translatePolygon(points: Polygon, dx: number, dy: number): Polygon {
  for (const [x, y] of points) {
    dx = Math.max(-x, Math.min(1 - x, dx));
    dy = Math.max(-y, Math.min(1 - y, dy));
  }
  return points.map(([x, y]) => [x + dx, y + dy]);
}

// Editing and detection use the same test, including edges and concave contours.
export function contains(polygon: Polygon, { x, y }: { x: number; y: number }) {
  if (!polygon || polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [ax, ay] = polygon[j];
    const [bx, by] = polygon[i];
    // A projected corner can differ by one rounding step on either axis.
    if (Math.abs(x - ax) < 1e-12 && Math.abs(y - ay) < 1e-12) return true;
    const cross = (x - ax) * (by - ay) - (y - ay) * (bx - ax);
    if (Math.abs(cross) < 1e-10 && (x - ax) * (x - bx) <= 0 && (y - ay) * (y - by) <= 0) return true;
    if (ay > y !== by > y && x < ax + ((y - ay) * (bx - ax)) / (by - ay)) inside = !inside;
  }
  return inside;
}
