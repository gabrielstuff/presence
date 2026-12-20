import { VERSION } from './detector.js';
import { isVisibleLandmark } from './presence-policy.mjs';

export function createDebug(camera, movie) {
  const panel = document.getElementById('debug');
  const button = document.getElementById('toggleDebug');
  const preview = document.getElementById('cameraPreview');
  const hint = document.getElementById('cameraHint');
  const metrics = document.getElementById('metrics');
  const ctx = preview.getContext('2d');

  function toggle(open) {
    panel.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
  }
  button.onclick = () => toggle(panel.hidden);
  document.getElementById('closeDebug').onclick = () => toggle(false);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') toggle(false);
    if (event.code !== 'Space' || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.target.closest('input,select,textarea,button,a,[contenteditable="true"]')) return;
    event.preventDefault();
    toggle(panel.hidden);
  });

  // One mirrored canvas keeps the preview and annotations in the same coordinates.
  function draw(result) {
    hint.hidden = Boolean(result);
    if (!result) {
      ctx.clearRect(0, 0, preview.width, preview.height);
      return;
    }
    if (panel.hidden || camera.readyState < 2) return;
    const { width, height, faces, poses } = result;
    if (preview.width !== width) preview.width = width;
    if (preview.height !== height) preview.height = height;
    ctx.drawImage(camera, 0, 0, width, height);
    ctx.strokeStyle = ctx.fillStyle = '#cbf59e';
    ctx.lineWidth = 2;
    for (const { box } of faces) {
      if (box) ctx.strokeRect(box.originX, box.originY, box.width, box.height);
    }
    for (const pose of poses) {
      for (const point of pose) {
        if (!isVisibleLandmark(point)) continue;
        ctx.beginPath();
        ctx.arc(point.x * width, point.y * height, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function update({ now, session, mode, presence, present, tolerance, delay, blocked, error }) {
    if (panel.hidden) return;
    const { result, capturedAt } = presence;
    const angle = result?.orientationAngle;
    metrics.textContent = [
      `MediaPipe : ${VERSION}`,
      `Moteur : ${session.backend ?? '—'}`,
      `Détection : ${mode.label}`,
      `Orientation : ${Number.isFinite(angle) ? angle.toFixed(1) + '°' : '—'} · seuil ${tolerance}°`,
      `Présence acceptée : ${present ? 'oui' : 'non'}`,
      `Visages : ${result?.faces.length ?? 0} · Corps : ${result?.poses.length ?? 0}`,
      `Calcul : ${result ? result.inferenceMs.toFixed(1) + ' ms' : '—'}`,
      `Cadence cible : ${session.interval ? (1000 / session.interval).toFixed(1) + ' analyses/s' : '—'}`,
      `Dernière capture analysée : ${result ? Math.round(now - capturedAt) + ' ms' : '—'}`,
      `Délai absence : ${delay} s`,
      `Étape caméra : ${session.stage}`,
      `Caméra : ${camera.videoWidth} × ${camera.videoHeight}`,
      `Vidéo : ${movie.videoWidth} × ${movie.videoHeight}`,
      `Lecture : ${movie.paused ? 'pause' : 'en cours'}${blocked ? ' (bloquée)' : ''}`,
      `Rendu : WebGL · ${movie.requestVideoFrameCallback ? 'video frame callback' : 'animation frame'}`,
      `Dernière erreur : ${error || session.fallback || '—'}`,
    ].join('\n');
  }
  return { draw, update };
}
