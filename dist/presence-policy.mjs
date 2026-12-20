// Tasks run in order until one detects a person.
export const modes = {
  both: {
    label: 'Présence — desktop',
    hint: 'Un visage ou un corps suffit.',
    tasks: ['faces', 'poses'],
    defaultFor: 'desktop',
  },
  facing: {
    label: 'Face à l’écran — mobile',
    hint: 'Caméra frontale. Orientation de la tête, pas suivi des yeux.',
    tasks: ['orientation'],
    usesAngle: true,
    defaultFor: 'mobile',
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
};

export function defaultMode(isMobile) {
  const device = isMobile ? 'mobile' : 'desktop';
  const ids = Object.keys(modes);
  return ids.find(id => modes[id].defaultFor === device) ?? ids[0];
}

export function isVisibleLandmark(point) {
  return point.visibility > 0.5;
}

export function hasPresence({ faces, poses }) {
  return faces.length > 0 || poses.some(pose => pose.filter(isVisibleLandmark).length >= 5);
}

// The third column of MediaPipe's 4×4 transform is the face normal.
// Normalizing removes scale. Translation and roll do not change this angle.
export function faceAngle(matrix) {
  const m = matrix?.data;
  if (matrix?.rows !== 4 || matrix?.columns !== 4 || m?.length !== 16) return null;
  if (![m[8], m[9], m[10]].every(Number.isFinite)) return null;
  const length = Math.hypot(m[8], m[9], m[10]);
  if (!Number.isFinite(length) || length < 1e-6) return null;
  const cosine = Math.max(-1, Math.min(1, m[10] / length));
  return (Math.acos(cosine) * 180) / Math.PI;
}

export function qualifies(result, modeId, tolerance) {
  if (!Object.hasOwn(modes, modeId) || !result?.found) return false;
  if (!modes[modeId].usesAngle) return true;
  return (
    result.faces?.length > 0 &&
    Number.isFinite(result.orientationAngle) &&
    result.orientationAngle <= tolerance
  );
}
