import { createCamera } from '../composables/camera-access.ts';
import type { Config } from '../composables/config.ts';
import { bindControls } from '../operators/controls.ts';
import { createDebug } from '../operators/debug.ts';
import { byId as $ } from '../presenters/dom.ts';
import { createPlayer } from '../operators/player.ts';
import { Presence } from '../composables/presence.ts';
import { modes } from '../composables/presence-policy.ts';
import { createRenderer } from '../presenters/renderer.ts';
import { createScore } from '../composables/score.ts';
import { createSettings } from '../operators/settings.ts';

const film = $('film', HTMLCanvasElement);
const panel = $('debug');
const cameraHelp = $('cameraHelp', HTMLDetailsElement);
const movie = $('source', HTMLVideoElement);
const camera = $('camera', HTMLVideoElement);
const start = $('start', HTMLButtonElement);
const stop = $('stop', HTMLButtonElement);
const presence = new Presence();
let render: ReturnType<typeof createRenderer> | null = null;
let lastError: string | null = null;
let nextStatus = 0;
let cameraMessage = $('message').textContent;

function notice(message: string | null) {
  if (message) lastError = message;
  $('message').textContent = message ?? cameraMessage;
  $('mediaNotice').textContent = message ?? '';
}
const player = createPlayer(movie, {
  async loadDemo(signal) {
    // Serve Safari a seekable blob even when the static host ignores Range requests.
    const response = await fetch(new URL('../demo.mp4', import.meta.url), { signal });
    if (!response.ok) throw new Error('Film d’essai indisponible.');
    return response.blob();
  },
  onLoad() {
    if (session.stage === 'inactive') startCamera();
    else session.invalidate();
  },
  onNotice: notice,
});
const score = createScore(notice);
const settings = createSettings({
  onChange(key) {
    movie.loop = settings.config.settings.loop;
    if (key === 'mode' || key === 'anchor')
      session.configure(settings.config.mode, settings.config.settings.anchor);
    else if (key === 'zones' || key === 'angle' || key === 'stability') session.invalidate();
  },
  onFiles(kind, files) {
    if (kind === 'film') return player.load(files[0]);
    score.setFiles(kind, files);
    if (files.length) setSound(true);
    else if (!movie.muted) score.unlock();
  },
});
movie.loop = settings.config.settings.loop;
const debug = createDebug(camera, movie);
const session = createCamera(camera, {
  onReset() {
    presence.reset();
    player.sync(false);
    score.stop();
    debug.draw(null);
  },
  onResult(result, timestamp) {
    const config = settings.config;
    presence.observe(result, timestamp, performance.now(), config);
    // Refresh counts on the next paint, even for brief crossings.
    if (modes[config.mode].usesZones) nextStatus = 0;
    debug.draw(presence.result);
  },
  onState(stage, message, failure) {
    const stopped = stage === 'inactive';
    const retry = stage === 'waiting' || !!failure;
    start.hidden = !stopped && !retry;
    start.disabled = !render;
    start.textContent = retry ? 'Réessayer' : 'Activer la caméra';
    stop.hidden = stop.disabled = stopped;
    cameraHelp.hidden = stage !== 'waiting' && failure?.stage !== 'permission';
    cameraHelp.open = false;
    $('cameraHint').textContent = stopped ? '' : 'Connexion à la caméra…';
    $('presence').hidden = stage !== 'active';
    $('signal').classList.toggle('live', stage === 'active');
    cameraMessage = stage === 'active' ? '' : message;
    notice(null);
    if (failure) lastError = failure.stage + ' · ' + failure.error.name + ' · ' + failure.error.message;
  },
});

function startCamera() {
  if (!render) return;
  lastError = null;
  void session.start(settings.config.mode, settings.config.settings.anchor);
}
start.onclick = startCamera;
stop.onclick = () => session.stop();
$('recalibrate').onclick = () => session.recalibrate();
document.addEventListener('visibilitychange', session.invalidate);
let resumeCamera = false;
window.addEventListener('pagehide', () => {
  resumeCamera = session.stage !== 'inactive';
  session.stop();
});
window.addEventListener('pageshow', event => {
  if (event.persisted && resumeCamera) startCamera();
});

function setSound(enabled: boolean) {
  $('sound').setAttribute('aria-pressed', String(enabled));
  $('sound').setAttribute('aria-label', enabled ? 'Couper le son' : 'Activer le son');
  movie.muted = !enabled;
  notice(null);
  score.mute(!enabled);
  if (enabled) score.unlock();
  player.retry();
}
$('sound').onclick = () => setSound(movie.muted);
bindControls(film, settings);

function updateStatus(now: number, present: boolean, config: Config) {
  player.updateTimeline();
  const mode = modes[config.mode];
  const { angle, pause } = config.settings;
  let status = 'En attente';
  if (present) status = mode.usesAngle ? 'Face à l’écran' : 'Présence détectée';
  else if (mode.usesZones && !presence.stale(now) && presence.result?.occupancy?.count)
    status = 'Vérification de la stabilité…';
  else if (
    mode.usesZones &&
    config.floor &&
    config.settings.anchor === 'feet' &&
    !presence.stale(now) &&
    presence.result?.poses.length &&
    !presence.result.occupancy?.points.length
  )
    status = 'Pieds non détectés. Vérifie le cadrage.';
  else if (mode.usesAngle && !presence.stale(now) && presence.result?.faces.length) status = 'Hors tolérance';
  $('presence').textContent = status;
  if (!presence.result || presence.stale(now)) debug.draw(null);
  debug.update({
    now,
    session,
    mode,
    presence,
    present,
    tolerance: angle,
    delay: pause,
    blocked: player.blocked,
    error: lastError,
  });
}

function disableRenderer(message: string) {
  render = null;
  lastError = message;
  session.stop(message);
}
film.addEventListener('webglcontextlost', event => {
  event.preventDefault();
  disableRenderer('Contexte WebGL perdu. Rechargez la page.');
});

function tick(now: number) {
  if (!render) return;
  if (!document.hidden) {
    void session.scan(now);
    const config = settings.config;
    const present = presence.present(now, config.settings.pause * 1000);
    player.sync(present);
    const count = presence.result?.occupancy?.count ?? 1;
    const rate = score.tick(now, present && !movie.paused && !movie.ended, count, {
      ...config.settings,
      crowd: config.crowd,
      speed: modes[config.mode].usesZones ? config.settings.speed : 100,
    });
    if (Math.abs(movie.playbackRate - rate) >= 0.01 || (rate === 1 && movie.playbackRate !== 1))
      movie.playbackRate = rate;
    try {
      render(config.settings.fit);
    } catch (error) {
      disableRenderer('Rendu vidéo interrompu. ' + (error instanceof Error ? error.message : String(error)));
      return;
    }
    if (!panel.hidden && now >= nextStatus) {
      updateStatus(now, present, config);
      nextStatus = now + 200;
    }
  }
  requestAnimationFrame(tick);
}

try {
  render = createRenderer(film, movie);
  void player.load();
  requestAnimationFrame(tick);
} catch (error) {
  disableRenderer(error instanceof Error ? error.message : String(error));
}
