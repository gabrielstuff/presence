import { requestCamera, cameraFailure } from './camera-access.mjs';
import { qualifies } from './presence-policy.mjs';
import { VERSION, createDetector } from './detector.js';
const $ = id => document.getElementById(id),
  movie = $('source'),
  cam = $('camera'),
  canvas = $('film');
let active = false,
  starting = false,
  present = false,
  lastSeen = -Infinity,
  lastFrame = -1,
  lastCheck = 0,
  lastFresh = 0,
  stream,
  url,
  playing = false,
  blocked = false;
let worker,
  detector,
  busy = false,
  generation = 0,
  backend = '—',
  result = null,
  inferenceMs = 0,
  interval = 120,
  debug = false,
  lastUI = 0,
  lastTexture = -1,
  dirty = true,
  textureWidth = 0,
  textureHeight = 0,
  lastError = '—',
  acceptAfter = 0,
  cameraStage = 'inactive',
  cameraAttemptedForVideo = false;
const say = t => ($('message').textContent = t);
const mobileDefault =
  navigator.userAgentData?.mobile === true ||
  (matchMedia('(pointer: coarse)').matches && matchMedia('(hover: none)').matches);
$('mode').value = mobileDefault ? 'facing' : 'both';
function updateMode() {
  const facing = $('mode').value === 'facing';
  $('angleSettings').hidden = !facing;
  $('modeHint').textContent = facing
    ? 'Caméra frontale. Orientation de la tête, pas suivi des yeux.'
    : 'Un visage ou un corps suffit.';
}
$('mode').onchange = updateMode;
updateMode();
$('angle').oninput = () => {
  $('angleValue').textContent = $('angle').value + '°';
  present = false;
  lastSeen = -Infinity;
  acceptAfter = performance.now();
  sync();
};

const gl = canvas.getContext('webgl', {
  alpha: false,
  antialias: false,
  depth: false,
  stencil: false,
  powerPreference: 'low-power',
});
let contextLost = false;
function shader(type, source) {
  const s = gl.createShader(type);
  gl.shaderSource(s, source);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
  return s;
}
let texture;
if (gl) {
  const p = gl.createProgram();
  gl.attachShader(
    p,
    shader(
      gl.VERTEX_SHADER,
      'attribute vec2 a; varying vec2 uv; void main(){uv=vec2((a.x+1.0)/2.0,(1.0-a.y)/2.0);gl_Position=vec4(a,0.0,1.0);}',
    ),
  );
  gl.attachShader(
    p,
    shader(
      gl.FRAGMENT_SHADER,
      'precision mediump float; varying vec2 uv; uniform sampler2D tex; void main(){gl_FragColor=texture2D(tex,uv);}',
    ),
  );
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
  gl.useProgram(p);
  const b = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, b);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW,
  );
  const a = gl.getAttribLocation(p, 'a');
  gl.enableVertexAttribArray(a);
  gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  for (const [name, value] of [
    [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
    [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
  ])
    gl.texParameteri(gl.TEXTURE_2D, name, value);
} else {
  say('WebGL est indisponible dans ce navigateur.');
  $('start').disabled = true;
}
function wanted() {
  return active && present && !document.hidden && !!url && !blocked;
}
function sync() {
  if (!wanted()) {
    movie.pause();
    return;
  }
  if (movie.paused && !playing && !movie.ended) {
    playing = true;
    movie
      .play()
      .catch(e => {
        if (e.name === 'AbortError') return;
        blocked = true;
        lastError = e.message;
        $('authorize').hidden = false;
        say('Votre navigateur demande un clic pour autoriser la lecture.');
      })
      .finally(() => {
        playing = false;
        if (!wanted()) movie.pause();
      });
  }
}
function release() {
  worker?.terminate();
  worker = null;
  detector?.close();
  detector = null;
  busy = false;
}
function stop(message = 'Caméra arrêtée.') {
  generation++;
  cameraStage = 'inactive';
  active = starting = present = false;
  lastSeen = -Infinity;
  movie.pause();
  release();
  stream?.getTracks().forEach(t => t.stop());
  stream = null;
  cam.srcObject = null;
  $('start').disabled = !gl || contextLost;
  $('start').hidden = false;
  $('start').textContent = 'Réactiver la caméra';
  $('stop').hidden = true;
  $('stop').disabled = true;
  $('mode').disabled = false;
  $('cameraHint').style.display = 'grid';
  $('presence').textContent = 'Inactive';
  result = null;
  drawOverlay();
  say(message);
}
function applyResult(data) {
  busy = false;
  if (!active || document.hidden || data.timestamp < acceptAfter) return;
  result = data;
  inferenceMs = data.inferenceMs;
  interval = Math.min(500, Math.max(100, inferenceMs * 1.5));
  const now = performance.now();
  lastFresh = now;
  // Discard an inference that took too long: it no longer describes the current scene.
  if (now - data.timestamp > 1000) {
    present = false;
    sync();
    return;
  }
  const accepted = qualifies(data, $('mode').value, Number($('angle').value));
  if (accepted) lastSeen = data.timestamp;
  present = accepted || now - lastSeen < Number($('delay').value) * 1000;
  sync();
  drawOverlay();
}
async function recoverWorker(message) {
  if (!active || !worker) return;
  const session = generation;
  worker.terminate();
  worker = null;
  busy = true;
  present = false;
  lastSeen = -Infinity;
  sync();
  lastError = 'Repli worker : ' + message;
  try {
    const fallback = await createDetector($('mode').value);
    if (session !== generation) {
      fallback.close();
      return;
    }
    detector = fallback;
    backend = `Fil principal · ${fallback.delegate}`;
    busy = false;
    lastFresh = performance.now();
    interval = 200;
    say('Détection active en mode compatible avec votre navigateur.');
  } catch (e) {
    lastError = e.message;
    stop('Détection indisponible : ' + e.message);
  }
}
async function prepare(mode) {
  if (window.Worker && window.OffscreenCanvas && window.createImageBitmap) {
    try {
      await new Promise((resolve, reject) => {
        const w = new Worker('./detection-worker.js');
        worker = w;
        const timer = setTimeout(() => reject(Error('Délai de chargement du worker dépassé')), 45000);
        w.onerror = e => {
          clearTimeout(timer);
          reject(Error(e.message));
          if (active) stop('Erreur du moteur de détection. Réactivez la caméra.');
        };
        w.onmessage = ({ data }) => {
          if (data.type === 'ready') {
            clearTimeout(timer);
            backend = `Worker · ${data.delegate}`;
            resolve();
          } else if (data.type === 'error') {
            clearTimeout(timer);
            reject(Error(data.message));
            if (active) void recoverWorker(data.message);
          } else if (data.type === 'result') applyResult(data);
        };
        w.postMessage({ type: 'init', mode });
      });
      return;
    } catch (e) {
      lastError = 'Repli : ' + e.message;
      worker?.terminate();
      worker = null;
    }
  }
  detector = await createDetector(mode);
  backend = `Fil principal · ${detector.delegate}`;
  interval = 200;
}
async function startCamera() {
  if (active || starting || !gl || contextLost) return;
  starting = true;
  cameraStage = 'permission';
  const session = ++generation;
  $('start').textContent = 'Autorisation…';
  $('start').disabled = true;
  $('mode').disabled = true;
  $('cameraHelp').hidden = true;
  say('Demande d’accès à la caméra…');
  const reminder = setTimeout(() => {
    if (session === generation && cameraStage === 'permission') {
      $('cameraHelp').hidden = false;
      say('Aucune fenêtre ? Vérifiez le réglage Caméra de Safari pour ce site, puis réessayez.');
    }
  }, 8000);
  try {
    const requested = await requestCamera();
    clearTimeout(reminder);
    if (session !== generation) {
      requested.getTracks().forEach(t => t.stop());
      return;
    }
    stream = requested;
    cameraStage = 'video';
    say('Caméra autorisée. Ouverture du flux…');
    $('start').textContent = 'Ouverture…';
    cam.srcObject = stream;
    cam.muted = true;
    cam.setAttribute('playsinline', '');
    cam.setAttribute('muted', '');
    await cam.play();
    if (session !== generation) return;
    cameraStage = 'model';
    $('start').textContent = 'Détection…';
    say('Caméra active. Chargement de la détection…');
    await prepare($('mode').value);
    if (session !== generation) {
      release();
      return;
    }
    active = true;
    starting = false;
    cameraStage = 'active';
    blocked = false;
    lastSeen = -Infinity;
    lastFrame = -1;
    lastFresh = performance.now();
    $('stop').disabled = false;
    $('stop').hidden = false;
    $('start').hidden = true;
    $('cameraHint').style.display = 'none';
    $('cameraHelp').hidden = true;
    const track = stream.getVideoTracks()[0];
    track.onended = () => stop('La caméra a été déconnectée.');
    track.onmute = () => {
      present = false;
      lastSeen = -Infinity;
      sync();
    };
    say(
      $('mode').value === 'facing'
        ? 'Lecture quand vous êtes face à l’écran.'
        : 'Lecture quand une personne est détectée.',
    );
  } catch (e) {
    if (session !== generation) return;
    const stage = cameraStage;
    lastError = `${stage} · ${e.name}: ${e.message}`;
    stop(cameraFailure(e, stage));
    $('start').textContent = 'Réessayer la caméra';
    $('cameraHelp').hidden = stage !== 'permission';
  } finally {
    clearTimeout(reminder);
  }
}
$('start').onclick = startCamera;
$('openDirect').href = location.origin + location.pathname;
$('retryCamera').onclick = () => {
  if (starting && cameraStage === 'permission') stop();
  $('start').click();
};
$('stop').onclick = () => stop();
$('choose').onclick = () => $('file').click();
$('share').onclick = async () => {
  const shareUrl = location.origin + location.pathname;
  try {
    if (navigator.share) {
      await navigator.share({ title: 'Présence', url: shareUrl });
      return;
    }
    await navigator.clipboard.writeText(shareUrl);
    $('share').textContent = 'Lien copié';
    setTimeout(() => ($('share').textContent = 'Partager'), 2000);
  } catch (e) {
    if (e.name === 'AbortError') return;
    $('shareFallback').hidden = false;
    $('shareUrl').value = shareUrl;
    $('shareUrl').select();
  }
};
// Start on loadstart, not loadeddata: iOS may defer video preloading.
movie.addEventListener('loadstart', () => {
  if (cameraAttemptedForVideo) return;
  cameraAttemptedForVideo = true;
  void startCamera();
});
url = './demo.mp4';
movie.src = url;
$('filename').textContent = 'Vidéo de test';
movie.addEventListener('loadeddata', () => {
  $('placeholder').hidden = true;
  dirty = true;
});

$('file').onchange = () => {
  const f = $('file').files[0];
  if (!f) return;
  cameraAttemptedForVideo = false;
  movie.pause();
  present = false;
  lastSeen = -Infinity;
  acceptAfter = performance.now();
  blocked = false;
  $('authorize').hidden = true;
  if (url) URL.revokeObjectURL(url);
  url = URL.createObjectURL(f);
  movie.src = url;
  lastTexture = -1;
  dirty = true;
  $('filename').textContent = f.name;
  $('placeholder').style.display = 'none';
  movie.load();
  say('Vidéo chargée.');
};
movie.onerror = () => {
  blocked = true;
  movie.pause();
  lastError = 'Codec vidéo non pris en charge';
  say('Format illisible. Pour Safari et Chrome, essayez un MP4 H.264 avec audio AAC.');
};
$('authorize').onclick = () => {
  blocked = false;
  const p = movie.play();
  if (!active || !present) movie.pause();
  p.then(() => {
    $('authorize').hidden = true;
    if (!wanted()) movie.pause();
  }).catch(e => {
    if (e.name !== 'AbortError') {
      blocked = true;
      lastError = e.message;
      say('Lecture refusée. Essayez sans le son.');
    }
  });
};
$('sound').onchange = () => {
  movie.muted = !$('sound').checked;
  blocked = false;
  sync();
};
$('loop').onchange = () => (movie.loop = $('loop').checked);
$('delay').oninput = () =>
  ($('delayValue').textContent = Number($('delay').value).toLocaleString('fr') + ' s');
$('seek').oninput = () => {
  if (Number.isFinite(movie.duration)) movie.currentTime = (movie.duration * Number($('seek').value)) / 100;
};
$('fullscreen').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if ($('screen').requestFullscreen) await $('screen').requestFullscreen();
    else $('screen').classList.toggle('theater');
  } catch {
    $('screen').classList.toggle('theater');
  }
  dirty = true;
};
function toggleDebug(value = !debug) {
  debug = value;
  $('debug').hidden = !debug;
  $('overlay').hidden = !debug;
  $('toggleDebug').setAttribute('aria-expanded', String(debug));
  drawOverlay();
  updateUI(performance.now());
}
$('toggleDebug').onclick = () => toggleDebug();
$('closeDebug').onclick = () => toggleDebug(false);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    $('screen').classList.remove('theater');
    dirty = true;
  }
  if (
    e.code !== 'Space' ||
    e.repeat ||
    e.ctrlKey ||
    e.altKey ||
    e.metaKey ||
    e.target.closest('input,select,textarea,button,a,[contenteditable="true"]')
  )
    return;
  e.preventDefault();
  toggleDebug();
});
document.addEventListener('visibilitychange', () => {
  present = false;
  lastSeen = -Infinity;
  acceptAfter = performance.now();
  lastFrame = -1;
  lastFresh = performance.now();
  sync();
});
window.addEventListener('pagehide', () => stop());
canvas.addEventListener('webglcontextlost', e => {
  e.preventDefault();
  contextLost = true;
  stop('Contexte WebGL perdu. Rechargez la page.');
});
new ResizeObserver(() => (dirty = true)).observe(canvas);
for (const event of ['loadeddata', 'seeked', 'pause', 'resize'])
  movie.addEventListener(event, () => (dirty = true));
const hasVideoCallback = typeof movie.requestVideoFrameCallback === 'function';
if (hasVideoCallback) {
  const frame = () => {
    dirty = true;
    movie.requestVideoFrameCallback(frame);
  };
  movie.requestVideoFrameCallback(frame);
}
const stamp = s =>
  Number.isFinite(s)
    ? Math.floor(s / 60)
        .toString()
        .padStart(2, '0') +
      ':' +
      Math.floor(s % 60)
        .toString()
        .padStart(2, '0')
    : '00:00';
function drawOverlay() {
  if (debug && cam.readyState >= 2) {
    const preview = $('cameraPreview');
    preview.width = cam.videoWidth;
    preview.height = cam.videoHeight;
    preview.getContext('2d').drawImage(cam, 0, 0);
  }
  const c = $('overlay'),
    ctx = c.getContext('2d');
  c.width = cam.videoWidth || 640;
  c.height = cam.videoHeight || 480;
  ctx.clearRect(0, 0, c.width, c.height);
  if (!debug || !result) return;
  ctx.strokeStyle = '#cbf59e';
  ctx.fillStyle = '#cbf59e';
  ctx.lineWidth = 2;
  for (const f of result.faces) {
    const b = f.box;
    ctx.strokeRect(
      (b.originX / result.width) * c.width,
      (b.originY / result.height) * c.height,
      (b.width / result.width) * c.width,
      (b.height / result.height) * c.height,
    );
  }
  for (const pose of result.poses)
    for (const p of pose) {
      if (p.visibility < 0.5) continue;
      ctx.beginPath();
      ctx.arc(p.x * c.width, p.y * c.height, 3, 0, Math.PI * 2);
      ctx.fill();
    }
}
function updateUI(now) {
  $('presence').hidden = !active;
  $('badge').textContent = movie.paused ? 'EN PAUSE' : 'EN LECTURE';
  $('presence').textContent = active
    ? present
      ? $('mode').value === 'facing'
        ? 'Face à l’écran'
        : 'Détectée'
      : $('mode').value === 'facing' && result?.faces.length
        ? 'Hors tolérance'
        : 'Absente'
    : 'Inactive';
  $('time').textContent = stamp(movie.currentTime) + ' / ' + stamp(movie.duration);
  if (Number.isFinite(movie.duration) && movie.duration > 0 && document.activeElement !== $('seek'))
    $('seek').value = (movie.currentTime / movie.duration) * 100;
  if (debug)
    $('metrics').textContent =
      `MediaPipe : ${VERSION} (stable)\nMoteur : ${backend}\nDétection : ${$('mode').selectedOptions[0].text}\nOrientation : ${Number.isFinite(result?.orientationAngle) ? result.orientationAngle.toFixed(1) + '°' : '—'} · seuil ${$('angle').value}°\nPrésence acceptée : ${present ? 'oui' : 'non'}\nVisages : ${result?.faces.length ?? 0} · Corps : ${result?.poses.length ?? 0}\nCalcul : ${inferenceMs.toFixed(1)} ms\nCadence cible : ${(1000 / interval).toFixed(1)} analyses/s\nDernier résultat : ${active ? Math.max(0, Math.round(now - lastFresh)) + ' ms' : '—'}\nDélai absence : ${$('delay').value} s\nÉtape caméra : ${cameraStage}\nCaméra : ${cam.videoWidth} × ${cam.videoHeight}\nVidéo : ${movie.videoWidth} × ${movie.videoHeight}\nLecture : ${movie.paused ? 'pause' : 'en cours'}${blocked ? ' (bloquée)' : ''}\nRendu : WebGL · ${hasVideoCallback ? 'video frame callback' : 'animation frame'}\nDernière erreur : ${lastError}`;
}
async function infer(now) {
  busy = true;
  lastCheck = now;
  lastFrame = cam.currentTime;
  const session = generation;
  try {
    if (worker) {
      const bitmap = await createImageBitmap(cam);
      if (session !== generation || !active || document.hidden) {
        bitmap.close();
        busy = false;
        return;
      }
      worker.postMessage({ type: 'frame', bitmap, timestamp: now }, [bitmap]);
    } else applyResult({ ...detector.detect(cam, now), timestamp: now });
  } catch (e) {
    if (session === generation) {
      lastError = e.message;
      stop('Détection interrompue : ' + e.message);
    }
  }
}
function render() {
  if (!gl || contextLost || movie.readyState < 2 || !movie.videoWidth) return;
  if (!hasVideoCallback && lastTexture !== movie.currentTime) dirty = true;
  const dpr = Math.min(devicePixelRatio, 2),
    w = Math.round(canvas.clientWidth * dpr),
    h = Math.round(canvas.clientHeight * dpr);
  if (w !== canvas.width || h !== canvas.height) {
    canvas.width = w;
    canvas.height = h;
    dirty = true;
  }
  if (!dirty) return;
  gl.bindTexture(gl.TEXTURE_2D, texture);
  if (textureWidth !== movie.videoWidth || textureHeight !== movie.videoHeight) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, movie);
    textureWidth = movie.videoWidth;
    textureHeight = movie.videoHeight;
  } else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, movie);
  const r = Math.min(w / movie.videoWidth, h / movie.videoHeight),
    vw = movie.videoWidth * r,
    vh = movie.videoHeight * r;
  gl.clearColor(0, 0, 0, 1);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.viewport((w - vw) / 2, (h - vh) / 2, vw, vh);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
  dirty = false;
  lastTexture = movie.currentTime;
}
function tick(now) {
  if (active && !document.hidden) {
    if (now - lastFresh > 1200) {
      present = false;
      sync();
    }
    if (!busy && now - lastCheck >= interval && cam.readyState >= 2 && cam.currentTime !== lastFrame)
      void infer(now);
    sync();
  }
  if (!document.hidden) {
    try {
      render();
    } catch (e) {
      lastError = e.message;
      contextLost = true;
      stop('Rendu vidéo interrompu. Rechargez la page.');
    }
    if (now - lastUI >= 200) {
      lastUI = now;
      updateUI(now);
    }
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

window.presenceAppReady = true;
