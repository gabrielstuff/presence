import { VERSION } from './detector.js';
import { isVisibleLandmark } from './presence-policy.mjs';

export function createDebug(camera, movie, cancel) {
  const panel = document.getElementById('debug');
  const button = document.getElementById('toggleDebug');
  const preview = document.getElementById('cameraPreview');
  const hint = document.getElementById('cameraHint');
  const metrics = document.getElementById('metrics');
  const ctx = preview.getContext('2d');

  function toggle(open) {
    if (open === !panel.hidden) return;
    panel.hidden = !open;
    document.querySelector('.chrome').inert = open;
    if (open) panel.scrollTop = 0;
    else cancel();
    button.setAttribute('aria-expanded', String(open));
  }
  button.onclick = () => toggle(panel.hidden);
  document.getElementById('closeDebug').onclick = () => toggle(false);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') toggle(false);
    if (event.code !== 'Space' || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.target.closest('input,select,textarea,button,summary,a,[contenteditable="true"]')) return;
    event.preventDefault();
    toggle(panel.hidden);
  });

  // The image, zone handles and floor points share camera coordinates.
  function draw(result) {
    if (panel.hidden && camera.srcObject) return;
    const live = camera.readyState >= 2 && !!camera.srcObject;
    hint.hidden = live;
    if (!live) {
      ctx.clearRect(0, 0, preview.width, preview.height);
      return;
    }
    const width = camera.videoWidth,
      height = camera.videoHeight;
    if (preview.width !== width || preview.height !== height) {
      preview.width = width;
      preview.height = height;
    }
    document.getElementById('frame').style.setProperty('--ratio', width / height);
    ctx.drawImage(camera, 0, 0, width, height);
    if (!result) return;
    ctx.strokeStyle = ctx.fillStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.shadowColor = '#000';
    ctx.shadowBlur = 3;
    for (const { box } of result.faces) {
      if (box) ctx.strokeRect(box.originX, box.originY, box.width, box.height);
    }
    for (const pose of result.poses) {
      for (const point of pose) {
        if (!isVisibleLandmark(point)) continue;
        ctx.beginPath();
        ctx.arc(point.x * width, point.y * height, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    for (const { x, y, zone } of result.occupancy?.points ?? []) {
      ctx.beginPath();
      ctx.arc(x * width, y * height, 9, 0, Math.PI * 2);
      if (zone === 'play') ctx.fill();
      else ctx.stroke();
    }
  }

  function update({ now, session, mode, presence, present, tolerance, delay, blocked, error }) {
    if (panel.hidden) return;
    const { result, capturedAt } = presence;
    const angle = result?.orientationAngle;
    const people = presence.stale(now) ? null : result?.occupancy;
    document.getElementById('counts').textContent = mode.usesZones
      ? 'Attente ' +
        (people?.waiting ?? 0) +
        ' · Interaction ' +
        (people?.count ?? 0) +
        ' · ' +
        (movie.paused ? 0 : Math.round(movie.playbackRate * 100)) +
        ' %'
      : present
        ? 'Présence détectée'
        : 'En attente';
    if (!document.getElementById('advanced').open) return;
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
