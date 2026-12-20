import type {
  BoundingBox,
  FaceDetectorOptions,
  FaceLandmarkerOptions,
  Matrix,
  NormalizedLandmark,
  PoseLandmarkerOptions,
} from '@mediapipe/tasks-vision';
import type { Polygon, Zones } from './geometry.ts';

interface TaskOptions {
  faces: FaceDetectorOptions;
  poses: PoseLandmarkerOptions;
  orientation: FaceLandmarkerOptions;
}

export interface Mode {
  label: string;
  hint: string;
  tasks: (keyof TaskOptions)[];
  defaultFor?: 'desktop' | 'mobile';
  usesAngle?: boolean;
  usesZones?: boolean;
  options?: Partial<TaskOptions>;
}

type Coordinates = Pick<NormalizedLandmark, 'x' | 'y'>;
type Landmark = Pick<NormalizedLandmark, 'x' | 'y' | 'visibility'>;
type Visitor = Coordinates & { zone: 'wait' | 'play' | 'outside' };

export interface DetectionResult {
  width: number;
  height: number;
  faces: { box?: Omit<BoundingBox, 'angle'> }[];
  poses: Landmark[][];
  orientationAngle?: number | null;
  found: boolean;
  inferenceMs: number;
  occupancy?: ReturnType<typeof occupancy>;
}

export const MAX_VISITORS = 12;

// Tasks run in order until one detects a person.
const definitions = {
  both: {
    label: 'Visage ou corps',
    hint: 'Un visage ou un corps suffit.',
    tasks: ['faces', 'poses'],
    defaultFor: 'desktop',
  },
  facing: {
    label: 'Face à l’écran',
    hint: 'Caméra frontale. Orientation de la tête, pas suivi des yeux.',
    tasks: ['orientation'],
    usesAngle: true,
    defaultFor: 'mobile',
  },
  installation: {
    label: 'Installation',
    hint: 'Cadre les pieds des visiteurs. La zone d’attente est prioritaire.',
    tasks: ['poses'],
    usesZones: true,
    options: { poses: { numPoses: MAX_VISITORS } },
  },
  face: {
    label: 'Visage uniquement',
    hint: 'Un visage suffit, quelle que soit son orientation.',
    tasks: ['faces'],
  },
  body: {
    label: 'Corps uniquement',
    hint: 'La caméra doit voir suffisamment de points du corps.',
    tasks: ['poses'],
  },
} satisfies Record<string, Mode>;

export type ModeId = keyof typeof definitions;
export const modes: Record<ModeId, Mode> = definitions;

export function isModeId(value: unknown): value is ModeId {
  return typeof value === 'string' && Object.hasOwn(modes, value);
}

export function defaultMode(isMobile: boolean): ModeId {
  const device = isMobile ? 'mobile' : 'desktop';
  const ids = Object.keys(modes).filter(isModeId);
  return ids.find(id => modes[id].defaultFor === device) ?? ids[0];
}

export function isVisibleLandmark(point: Landmark | undefined): point is Landmark {
  return !!point && point.visibility > 0.5;
}

function visibleBody(pose: Landmark[]) {
  return pose.filter(isVisibleLandmark).length >= 5;
}

export function hasPresence({ faces, poses }: Pick<DetectionResult, 'faces' | 'poses'>) {
  return faces.length > 0 || poses.some(visibleBody);
}

function inFrame(point: Landmark | undefined): point is Landmark {
  return (
    isVisibleLandmark(point) &&
    Number.isFinite(point.x) &&
    Number.isFinite(point.y) &&
    point.x >= 0 &&
    point.x <= 1 &&
    point.y >= 0 &&
    point.y <= 1
  );
}

// Keep camera coordinates throughout. Never substitute a head or torso for
// a missing foot: its projection on the floor would fall in the wrong zone.
function floorPoint(pose: Landmark[]): Coordinates | null {
  if (!visibleBody(pose) || ![pose[23], pose[24]].some(inFrame)) return null;
  // Pose Landmarker 29–30 are the heels, 31–32 the tips of the feet.
  const feet = [pose[29], pose[30], pose[31], pose[32]].filter(inFrame);
  if (!feet.length) return null;
  const x = feet.reduce((sum, foot) => sum + foot.x, 0) / feet.length;
  const y = Math.max(...feet.map(foot => foot.y));
  return { x, y };
}

// Even–odd crossing rule for convex and concave zones, including their edges.
export function contains(polygon: Polygon, { x, y }: Coordinates) {
  if (!polygon || polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [ax, ay] = polygon[j];
    const [bx, by] = polygon[i];
    const cross = (x - ax) * (by - ay) - (y - ay) * (bx - ax);
    if (Math.abs(cross) < 1e-10 && (x - ax) * (x - bx) <= 0 && (y - ay) * (y - by) <= 0) return true;
    if (ay > y !== by > y && x < ax + ((y - ay) * (bx - ax)) / (by - ay)) inside = !inside;
  }
  return inside;
}

export function occupancy(result: Partial<Pick<DetectionResult, 'faces' | 'poses'>>, zones: Zones) {
  const points: Visitor[] = [];
  for (const pose of result?.poses ?? []) {
    const projection = floorPoint(pose);
    if (!projection) continue;
    const point: Visitor = { ...projection, zone: 'outside' };
    if (contains(zones.wait, point)) point.zone = 'wait';
    else if (contains(zones.play, point)) point.zone = 'play';

    // Merge duplicate tracks within 1% of the frame. Near a shared edge,
    // keep the waiting point regardless of the order returned by MediaPipe.
    const same = points.findIndex(p => Math.hypot(p.x - point.x, p.y - point.y) < 0.01);
    if (same === -1) points.push(point);
    else if (point.zone === 'wait' || points[same].zone === 'outside') points[same] = point;
  }
  return {
    count: points.filter(point => point.zone === 'play').length,
    waiting: points.filter(point => point.zone === 'wait').length,
    points,
  };
}

// The third column of MediaPipe's 4×4 transform is the face normal.
// Normalizing removes scale. Translation and roll do not change this angle.
export function faceAngle(matrix: Matrix | null | undefined) {
  const m = matrix?.data;
  if (matrix?.rows !== 4 || matrix?.columns !== 4 || m?.length !== 16) return null;
  if (![m[8], m[9], m[10]].every(Number.isFinite)) return null;
  const length = Math.hypot(m[8], m[9], m[10]);
  if (!Number.isFinite(length) || length < 1e-6) return null;
  const cosine = Math.max(-1, Math.min(1, m[10] / length));
  return (Math.acos(cosine) * 180) / Math.PI;
}

export function qualifies(
  result: Pick<DetectionResult, 'found'> & Partial<Pick<DetectionResult, 'faces' | 'orientationAngle'>>,
  modeId: ModeId,
  tolerance?: number,
) {
  if (!isModeId(modeId) || !result.found) return false;
  if (!modes[modeId].usesAngle) return true;
  const angle = result.orientationAngle;
  return (
    Boolean(result.faces?.length) &&
    angle != null &&
    Number.isFinite(angle) &&
    tolerance != null &&
    angle <= tolerance
  );
}
