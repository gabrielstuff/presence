// MediaPipe facial transform: 4×4 column-major, canonical face to camera.
// The third rotation column is the face normal. Translation/scale do not affect
// its angle to the camera axis; rolling the head alone keeps the normal fixed.
export function faceAngle(matrix) {
  const m = matrix?.data;
  if (
    matrix?.rows !== 4 ||
    matrix?.columns !== 4 ||
    m?.length !== 16 ||
    ![m[8], m[9], m[10]].every(Number.isFinite)
  )
    return null;
  const length = Math.hypot(m[8], m[9], m[10]);
  if (length < 1e-6) return null;
  return (Math.acos(Math.max(-1, Math.min(1, m[10] / length))) * 180) / Math.PI;
}
export function qualifies(result, mode, tolerance) {
  if (mode !== 'facing') return !!result?.found;
  return (
    !!result?.faces?.length &&
    Number.isFinite(result.orientationAngle) &&
    result.orientationAngle <= tolerance
  );
}
