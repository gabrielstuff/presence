import { byId } from '../presenters/dom.ts';
import type { CameraSession } from '../composables/camera-access.ts';
import type { DetectionResult, Mode } from '../composables/presence-policy.ts';
import type { Presence } from '../composables/presence.ts';
import { VERSION } from '../composables/detector.ts';
import { isVisibleLandmark } from '../composables/presence-policy.ts';

interface DebugState {
  now: number;
  session: CameraSession;
  mode: Mode;
  presence: Presence;
  present: boolean;
  tolerance: number;
  delay: number;
  blocked: boolean;
  error: string | null;
}

export function createDebug(camera: HTMLVideoElement, movie: HTMLVideoElement) {
  const panel = byId('debug');
  const preview = byId('cameraPreview', HTMLCanvasElement);
  const hint = byId('cameraHint');
  const markers = byId('markers');
  const ceilingStatus = byId('ceilingStatus');
  const recalibrate = byId('recalibrate', HTMLButtonElement);
  const metrics = byId('metrics');
  const context = preview.getContext('2d');
  if (!context) throw new Error('Aperçu caméra indisponible.');
  const ctx = context;

  // Render exactly the points used for counting, above the editable contours.
  function showPoints(points: NonNullable<DetectionResult['occupancy']>['points']) {
    while (markers.children.length > points.length) markers.lastElementChild?.remove();
    for (const [index, point] of points.entries()) {
      const current = markers.children[index];
      const dot =
        current instanceof HTMLElement ? current : markers.appendChild(document.createElement('span'));
      dot.style.left = point.x * 100 + '%';
      dot.style.top = point.y * 100 + '%';
      if (point.metres === undefined) {
        delete dot.dataset.distance;
        delete dot.dataset.edge;
      } else {
        dot.dataset.distance = point.metres.toFixed(2).replace('.', ',') + ' m';
        dot.dataset.edge = point.x < 0.14 ? 'left' : point.x > 0.86 ? 'right' : '';
      }
    }
  }

  function draw(result: DetectionResult | null) {
    if (!result || panel.hidden) showPoints([]);
    if (panel.hidden && camera.srcObject) return;
    const live = camera.readyState >= 2 && !!camera.srcObject;
    if (hint.hidden !== live) hint.hidden = live;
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
    byId('frame').style.setProperty('--ratio', String(width / height));
    ctx.drawImage(camera, 0, 0, width, height);
    if (!result) return;
    if (result.occupancy) {
      showPoints(result.occupancy.points);
      return;
    }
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
  }

  function update({ now, session, mode, presence, present, tolerance, delay, blocked, error }: DebugState) {
    if (panel.hidden) return;
    const { result, capturedAt } = presence;
    const calibrated = session.calibrated;
    recalibrate.disabled = calibrated !== true;
    const calibration =
      calibrated === undefined
        ? 'En attente de la caméra'
        : calibrated
          ? 'Sol calibré'
          : 'Calibration en cours… Laisse le champ vide.';
    if (ceilingStatus.textContent !== calibration) ceilingStatus.textContent = calibration;
    const angle = result?.orientationAngle;
    const people = presence.stale(now) ? null : result?.occupancy;
    byId('counts').textContent = mode.usesZones
      ? 'Attente ' +
        (people?.waiting ?? 0) +
        ' · Interaction ' +
        (people?.count ?? 0) +
        ' · ' +
        (movie.paused ? 0 : Math.round(movie.playbackRate * 100)) +
        ' %'
      : '';
    if (!byId('advanced', HTMLDetailsElement).open) return;
    metrics.textContent = [
      ...(calibrated === undefined ? [`MediaPipe : ${VERSION}`] : [calibration]),
      `Moteur : ${session.backend ?? '—'}`,
      `Détection : ${mode.label}`,
      `Orientation : ${angle != null && Number.isFinite(angle) ? angle.toFixed(1) + '°' : '—'} · seuil ${tolerance}°`,
      `Présence acceptée : ${present ? 'oui' : 'non'}`,
      calibrated === undefined
        ? `Visages : ${result?.faces.length ?? 0} · Corps : ${result?.poses.length ?? 0}`
        : `Silhouettes : ${people?.points.length ?? 0}`,
      `Calcul : ${result ? result.inferenceMs.toFixed(1) + ' ms' : '—'}`,
      `Cadence cible : ${session.interval ? (1000 / session.interval).toFixed(1) + ' analyses/s' : '—'}`,
      `Dernière capture analysée : ${result ? Math.round(now - capturedAt) + ' ms' : '—'}`,
      `Délai absence : ${delay} s`,
      `Étape caméra : ${session.stage}`,
      `Caméra : ${camera.videoWidth} × ${camera.videoHeight}`,
      `Vidéo : ${movie.videoWidth} × ${movie.videoHeight}`,
      `Lecture : ${movie.paused ? 'pause' : 'en cours'}${blocked ? ' (bloquée)' : ''}`,
      `Rendu : WebGL · ${typeof movie.requestVideoFrameCallback === 'function' ? 'video frame callback' : 'animation frame'}`,
      `Dernière erreur : ${error || session.fallback || '—'}`,
    ].join('\n');
  }
  return { draw, update };
}
