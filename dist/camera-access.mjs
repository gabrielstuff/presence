import { openEngine } from './inference.js';

function requestCamera() {
  if (!isSecureContext) throw new Error('La caméra nécessite une page HTTPS.');
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Caméra indisponible. Ouvrez le lien dans Safari ou Chrome.');
  }
  const policy = document.permissionsPolicy || document.featurePolicy;
  if (policy?.allowsFeature && !policy.allowsFeature('camera')) {
    throw new Error('La caméra est bloquée dans cette fenêtre. Ouvrez le site dans un nouvel onglet.');
  }
  return navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: { ideal: 'user' }, width: { ideal: 640 }, height: { ideal: 480 } },
  });
}

function cameraFailure(error, stage) {
  if (stage === 'active') return 'Détection interrompue : ' + error.message;
  if (stage === 'video' || stage === 'model') {
    const source = stage === 'video' ? 'le flux vidéo' : 'la détection';
    return `Caméra autorisée, mais ${source} ne démarre pas : ${error.message}`;
  }
  switch (error.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Accès caméra bloqué.';
    case 'NotFoundError':
      return 'Aucune caméra accessible sur cet appareil.';
    case 'NotReadableError':
      return 'Caméra indisponible. Fermez les autres apps qui l’utilisent.';
    default:
      return error.message;
  }
}

// One lifetime for the stream, model and in-flight frames. Each start gets a
// new controller, including retries while a permission dialog is outstanding.
export function createCamera(video, { onState, onReset, onResult }) {
  let session;

  function stop(message = 'Caméra arrêtée.', error) {
    const previous = session;
    session = null;
    previous?.controller.abort();
    video.srcObject = null;
    onReset();
    onState('inactive', message, error);
  }

  function fail(run, error) {
    if (run !== session) return;
    const stage = run.stage === 'waiting' ? 'permission' : run.stage;
    stop(cameraFailure(error, stage), { stage, error });
  }

  function invalidate() {
    if (session) {
      session.revision++;
      session.lastFrame = -1;
    }
    onReset();
  }

  async function start(mode) {
    if (session) stop();
    const run = {
      controller: new AbortController(),
      revision: 0,
      lastFrame: -1,
      nextCheck: 0,
      interval: 120,
      busy: false,
    };
    session = run;
    const { signal } = run.controller;
    function transition(stage, message) {
      run.stage = stage;
      onState(stage, message);
    }
    transition('permission', 'Demande d’accès à la caméra…');
    const reminder = setTimeout(() => {
      if (run === session && run.stage === 'permission') {
        transition('waiting', 'Aucune réponse du navigateur. Vous pouvez réessayer.');
      }
    }, 8000);
    signal.addEventListener('abort', () => clearTimeout(reminder), { once: true });

    try {
      const stream = await requestCamera();
      clearTimeout(reminder);
      const release = () => stream.getTracks().forEach(track => track.stop());
      if (signal.aborted) return release();
      signal.addEventListener('abort', release, { once: true });

      run.track = stream.getVideoTracks()[0];
      run.track.onended = () => {
        if (run === session) stop('La caméra a été déconnectée.');
      };
      run.track.onmute = () => {
        if (run === session) invalidate();
      };
      transition('video', 'Caméra autorisée. Ouverture du flux…');
      video.srcObject = stream;
      await video.play();
      if (signal.aborted) return;

      transition('model', 'Caméra active. Chargement de la détection…');
      run.engine = await openEngine(mode, signal, error => {
        run.fallback = error.message;
        invalidate();
      });
      if (signal.aborted) return;
      transition('active');
    } catch (error) {
      fail(run, error);
    }
  }

  function scan(now) {
    const run = session;
    if (
      run?.stage !== 'active' ||
      run.busy ||
      run.track.muted ||
      now < run.nextCheck ||
      video.readyState < 2 ||
      video.currentTime === run.lastFrame
    )
      return;

    return analyze(run, now);
  }

  async function analyze(run, now) {
    const revision = run.revision;
    run.busy = true;
    run.lastFrame = video.currentTime;
    try {
      const result = await run.engine.detect(video, now);
      if (run !== session || revision !== run.revision || !result) return;
      run.interval = Math.min(500, Math.max(100, result.inferenceMs * 1.5));
      run.nextCheck = now + run.interval;
      onResult(result, now);
    } catch (error) {
      fail(run, error);
    } finally {
      run.busy = false;
    }
  }

  return {
    start,
    stop,
    invalidate,
    scan,
    get stage() {
      return session?.stage ?? 'inactive';
    },
    get backend() {
      return session?.engine?.backend;
    },
    get fallback() {
      return session?.fallback;
    },
    get interval() {
      return session?.interval;
    },
  };
}
