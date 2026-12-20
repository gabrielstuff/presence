import { createCamera } from './camera-access.mjs';
import { createDebug } from './debug.js';
import { createPlayer } from './player.js';
import { Presence } from './presence.mjs';
import { defaultMode, modes } from './presence-policy.mjs';
import { createRenderer } from './renderer.js';

const $ = id => document.getElementById(id);
const movie = $('source');
const camera = $('camera');
const mode = $('mode');
const angle = $('angle');
const delay = $('delay');
const start = $('start');
const stop = $('stop');
const screen = $('screen');
const siteUrl = location.origin + location.pathname;

let render;
let lastError;
let cameraMessage = $('message').textContent;
const presence = new Presence();
const debug = createDebug(camera, movie);
const player = createPlayer(movie, {
  onLoad() {
    if (session.stage === 'inactive') startCamera();
    else session.invalidate();
  },
  onNotice(message) {
    if (message) lastError = message;
    $('message').textContent = message ?? cameraMessage;
  },
});

const session = createCamera(camera, {
  onReset() {
    presence.reset();
    player.sync(false);
    debug.draw(null);
  },
  onResult(result, timestamp) {
    presence.observe(result, timestamp, performance.now(), mode.value, angle.valueAsNumber);
    debug.draw(presence.result);
  },
  onState(stage, message, failure) {
    const stopped = stage === 'inactive';
    const retry = stage === 'waiting' || Boolean(failure);
    start.hidden = !stopped && !retry;
    start.disabled = !render;
    start.textContent = retry ? 'Réessayer la caméra' : 'Réactiver la caméra';
    stop.hidden = stop.disabled = stopped;
    mode.disabled = !stopped;
    $('cameraHelp').hidden = stage !== 'waiting' && failure?.stage !== 'permission';
    $('presence').hidden = stage !== 'active';
    cameraMessage = stage === 'active' ? modes[mode.value].hint : message;
    $('message').textContent = cameraMessage;
    if (failure) lastError = `${failure.stage} · ${failure.error.name}: ${failure.error.message}`;
  },
});

function startCamera() {
  if (!render) return;
  lastError = null;
  void session.start(mode.value);
}
start.onclick = startCamera;
stop.onclick = () => session.stop();
document.addEventListener('visibilitychange', session.invalidate);
window.addEventListener('pagehide', () => session.stop());

for (const [id, { label }] of Object.entries(modes)) mode.add(new Option(label, id));
const mobile =
  navigator.userAgentData?.mobile === true || matchMedia('(pointer: coarse) and (hover: none)').matches;
mode.value = defaultMode(mobile);
function updateSettings() {
  const selected = modes[mode.value];
  $('angleSettings').hidden = !selected.usesAngle;
  $('modeHint').textContent = selected.hint;
  $('angleValue').value = angle.value + '°';
  $('delayValue').value = delay.valueAsNumber.toLocaleString('fr') + ' s';
}
mode.onchange = delay.oninput = updateSettings;
angle.oninput = () => {
  updateSettings();
  session.invalidate();
};
updateSettings();

$('openDirect').href = siteUrl;
$('share').onclick = async () => {
  try {
    if (navigator.share) {
      await navigator.share({ title: document.title, url: siteUrl });
      return;
    }
    await navigator.clipboard.writeText(siteUrl);
    $('share').textContent = 'Lien copié';
    setTimeout(() => {
      $('share').textContent = 'Partager';
    }, 2000);
  } catch (error) {
    if (error.name === 'AbortError') return;
    $('shareFallback').hidden = false;
    $('shareUrl').value = siteUrl;
    $('shareUrl').select();
  }
};

$('fullscreen').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (screen.requestFullscreen) await screen.requestFullscreen();
    else screen.classList.toggle('theater');
  } catch {
    screen.classList.toggle('theater');
  }
};
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') screen.classList.remove('theater');
});

function updateStatus(now, present) {
  player.updateTimeline();
  const selected = modes[mode.value];
  let status = 'Absente';
  if (present) status = selected.usesAngle ? 'Face à l’écran' : 'Détectée';
  else if (selected.usesAngle && !presence.stale(now) && presence.result?.faces.length) {
    status = 'Hors tolérance';
  }
  $('presence').textContent = status;
  debug.update({
    now,
    session,
    mode: selected,
    presence,
    present,
    tolerance: angle.value,
    delay: delay.value,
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
    const present = presence.present(now, delay.valueAsNumber * 1000);
    player.sync(present);
    try {
      render();
    } catch (error) {
      disableRenderer('Rendu vidéo interrompu. ' + error.message);
      return;
    }
    if (now >= nextStatus) {
      updateStatus(now, present);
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
