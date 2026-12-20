import { createCamera } from './camera-access.mjs';
import { createDebug } from './debug.js';
import { createPlayer } from './player.js';
import { Presence } from './presence.mjs';
import { modes, occupancy } from './presence-policy.mjs';
import { createRenderer } from './renderer.js';
import { createScore } from './score.js';
import { createSettings } from './settings.js';

const $ = id => document.getElementById(id);
const movie = $('source');
const camera = $('camera');
const start = $('start');
const stop = $('stop');
const screen = $('screen');
const siteUrl = location.origin + location.pathname;
const presence = new Presence();
let render;
let lastError;
let cameraMessage = $('message').textContent;

function notice(message) {
  if (message) lastError = message;
  $('message').textContent = message ?? cameraMessage;
  $('mediaNotice').textContent = message ?? '';
}
const player = createPlayer(movie, {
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
    if (key === 'mode' && session.stage !== 'inactive') startCamera();
    else if (key === 'zones' || key === 'angle') session.invalidate();
  },
  onFiles(kind, files) {
    if (kind === 'film') return player.load(files[0]);
    score.setFiles(kind, files);
    if (files.length) setSound(true);
    else if (!movie.muted) score.unlock();
  },
});
movie.loop = settings.config.settings.loop;
const debug = createDebug(camera, movie, settings.cancel);
const session = createCamera(camera, {
  onReset() {
    presence.reset();
    player.sync(false);
    score.stop();
    debug.draw(null);
  },
  onResult(result, timestamp) {
    const config = settings.config;
    if (modes[config.mode].usesZones) {
      result.occupancy = occupancy(result, config);
      result.found = result.occupancy.count > 0;
    }
    presence.observe(result, timestamp, performance.now(), config.mode, config.settings.angle);
    debug.draw(presence.result);
  },
  onState(stage, message, failure) {
    const stopped = stage === 'inactive';
    const retry = stage === 'waiting' || !!failure;
    start.hidden = !stopped && !retry;
    start.disabled = !render;
    start.textContent = retry ? 'Réessayer' : 'Activer';
    stop.hidden = stop.disabled = stopped;
    $('cameraAction').textContent = stopped ? 'Activer la caméra' : 'Arrêter la caméra';
    $('cameraAction').disabled = !render;
    $('cameraHelp').hidden = stage !== 'waiting' && failure?.stage !== 'permission';
    $('cameraHelp').open = false;
    $('cameraHint').textContent = stopped ? message : 'Connexion à la caméra…';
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
  void session.start(settings.config.mode);
}
start.onclick = startCamera;
stop.onclick = () => session.stop();
$('cameraAction').onclick = () => (session.stage === 'inactive' ? startCamera() : session.stop());
document.addEventListener('visibilitychange', session.invalidate);
let resumeCamera = false;
window.addEventListener('pagehide', () => {
  resumeCamera = session.stage !== 'inactive';
  session.stop();
});
window.addEventListener('pageshow', event => {
  if (event.persisted && resumeCamera) startCamera();
});

function setSound(enabled) {
  $('sound').setAttribute('aria-pressed', String(enabled));
  $('sound').setAttribute('aria-label', enabled ? 'Couper le son' : 'Activer le son');
  movie.muted = !enabled;
  notice(null);
  score.mute(!enabled);
  if (enabled) score.unlock();
  player.retry();
}
$('sound').onclick = () => setSound(movie.muted);
$('openDirect').href = siteUrl;
$('closeShare').onclick = () => {
  $('shareFallback').hidden = true;
};
$('share').onclick = async () => {
  try {
    if (navigator.share) return await navigator.share({ title: document.title, url: siteUrl });
    await navigator.clipboard.writeText(siteUrl);
    const button = $('share');
    button.classList.add('copied');
    setTimeout(() => button.classList.remove('copied'), 1800);
  } catch (error) {
    if (error.name === 'AbortError') return;
    $('shareFallback').hidden = false;
    $('shareUrl').value = siteUrl;
    $('shareUrl').select();
  }
};
$('fullscreen').onclick = async () => {
  if (screen.requestFullscreen) {
    try {
      await screen.requestFullscreen();
      return;
    } catch {
      /* iPhone uses the inline view. */
    }
  }
  screen.classList.add('theater');
};
$('film').onclick = () => {
  if (screen.classList.contains('theater')) screen.classList.remove('theater');
};
$('exit').onclick = () => {
  if (document.fullscreenElement) void document.exitFullscreen();
  screen.classList.remove('theater');
};
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') screen.classList.remove('theater');
});

function updateStatus(now, present, config) {
  player.updateTimeline();
  const mode = modes[config.mode];
  const { angle, pause } = config.settings;
  let status = 'En attente';
  if (present) status = mode.usesAngle ? 'Face à l’écran' : 'Présence détectée';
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

function disableRenderer(message) {
  render = null;
  lastError = message;
  session.stop(message);
}
$('film').addEventListener('webglcontextlost', event => {
  event.preventDefault();
  disableRenderer('Contexte WebGL perdu. Rechargez la page.');
});

let nextStatus = 0;
function tick(now) {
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
      render();
    } catch (error) {
      disableRenderer('Rendu vidéo interrompu. ' + error.message);
      return;
    }
    if (now >= nextStatus) {
      updateStatus(now, present, config);
      nextStatus = now + 200;
    }
  }
  requestAnimationFrame(tick);
}

try {
  render = createRenderer($('film'), movie);
  player.load();
  requestAnimationFrame(tick);
} catch (error) {
  disableRenderer(error.message);
}
window.presenceAppReady = true;
