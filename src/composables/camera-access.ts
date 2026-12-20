import { asError, openEngine } from './inference.ts';
import { cameraAllowed } from './camera-policy.ts';
import type { DetectionEngine } from './detection-types.ts';
import { type Anchor, type DetectionResult, type ModeId, modes } from './presence-policy.ts';
import { createOverheadEngine } from './overhead-engine.ts';

export type CameraStage = 'inactive' | 'permission' | 'waiting' | 'video' | 'model' | 'active';
export interface CameraFailure {
  stage: Exclude<CameraStage, 'inactive' | 'waiting'>;
  error: Error;
}

interface CameraCallbacks {
  onReset: () => void;
  onState: (stage: CameraStage, message: string, failure?: CameraFailure) => void;
  onResult: (result: DetectionResult, timestamp: number) => void;
}

interface CameraRun {
  stage: Exclude<CameraStage, 'inactive'>;
  controller: AbortController;
  engineController?: AbortController;
  mode: ModeId;
  overhead: boolean;
  revision: number;
  lastFrame: number;
  nextCheck: number;
  interval: number;
  busy: boolean;
  track?: MediaStreamTrack;
  engine?: DetectionEngine;
  fallback?: string;
}

function usesOverhead(mode: ModeId, anchor: Anchor) {
  return !!modes[mode].usesZones && anchor === 'overhead';
}

function requestCamera() {
  if (!isSecureContext) throw new Error('La caméra nécessite une page HTTPS.');
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Caméra indisponible. Ouvrez le lien dans Safari ou Chrome.');
  }
  if (cameraAllowed() === false) {
    throw new Error('La caméra est bloquée dans cette fenêtre. Ouvrez le site dans un nouvel onglet.');
  }
  return navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: { ideal: 'user' }, width: { ideal: 640 }, height: { ideal: 480 } },
  });
}

function cameraFailure(error: Error, stage: CameraFailure['stage']) {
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
export function createCamera(video: HTMLVideoElement, { onState, onReset, onResult }: CameraCallbacks) {
  let session: CameraRun | null = null;

  function stop(message = 'Caméra arrêtée.', error?: CameraFailure) {
    const previous = session;
    session = null;
    previous?.engineController?.abort();
    previous?.controller.abort();
    video.srcObject = null;
    onReset();
    onState('inactive', message, error);
  }

  function fail(run: CameraRun, cause: unknown) {
    if (run !== session) return;
    const error = asError(cause);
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

  function transition(run: CameraRun, stage: CameraRun['stage'], message = '') {
    run.stage = stage;
    onState(stage, message);
  }

  // The detector can change while the camera stays open. Do not let a late
  // model download replace the new detector or report a stale error.
  async function loadEngine(run: CameraRun) {
    run.engineController?.abort();
    const controller = new AbortController();
    run.engineController = controller;
    run.engine = undefined;
    run.fallback = undefined;
    run.nextCheck = 0;
    const { signal } = controller;
    transition(run, 'model', 'Caméra active. Chargement de la détection…');
    try {
      const engine = run.overhead
        ? createOverheadEngine()
        : await openEngine(run.mode, signal, error => {
            if (signal.aborted) return;
            run.fallback = error.message;
            invalidate();
          });
      if (signal.aborted) return;
      run.engine = engine;
      transition(run, 'active');
    } catch (error) {
      if (!signal.aborted) fail(run, error);
    }
  }

  function configure(mode: ModeId, anchor: Anchor) {
    const run = session;
    if (!run) return;
    invalidate();
    const overhead = usesOverhead(mode, anchor);
    if (mode === run.mode && run.overhead === overhead) return;
    run.mode = mode;
    run.overhead = overhead;
    if (run.stage === 'active' || run.stage === 'model') void loadEngine(run);
  }

  async function start(mode: ModeId, anchor: Anchor) {
    if (session) stop();
    const run: CameraRun = {
      stage: 'permission',
      mode,
      overhead: usesOverhead(mode, anchor),
      controller: new AbortController(),
      revision: 0,
      lastFrame: -1,
      nextCheck: 0,
      interval: 120,
      busy: false,
    };
    session = run;
    const { signal } = run.controller;
    onState(run.stage, 'Demande d’accès à la caméra…');
    const reminder = setTimeout(() => {
      if (run === session && run.stage === 'permission') {
        transition(run, 'waiting', 'Aucune réponse du navigateur. Vous pouvez réessayer.');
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
      if (!run.track) throw new Error('Aucune piste vidéo disponible.');
      run.track.onended = () => {
        if (run === session) stop('La caméra a été déconnectée.');
      };
      run.track.onmute = () => {
        if (run === session) invalidate();
      };
      transition(run, 'video', 'Caméra autorisée. Ouverture du flux…');
      video.srcObject = stream;
      await video.play();
      if (signal.aborted) return;

      await loadEngine(run);
    } catch (error) {
      fail(run, error);
    }
  }

  function scan(now: number) {
    const run = session;
    if (
      run?.stage !== 'active' ||
      run.busy ||
      !run.engine ||
      !run.track ||
      run.track.muted ||
      now < run.nextCheck ||
      video.readyState < 2 ||
      video.currentTime === run.lastFrame
    )
      return;

    return analyze(run, run.engine, now);
  }

  async function analyze(run: CameraRun, engine: DetectionEngine, now: number) {
    const revision = run.revision;
    run.busy = true;
    run.lastFrame = video.currentTime;
    try {
      const result = await engine.detect(video, now);
      if (run !== session || revision !== run.revision || !result) return;
      run.interval = Math.min(500, Math.max(100, result.inferenceMs * 1.5));
      run.nextCheck = now + run.interval;
      onResult(result, now);
    } catch (error) {
      if (run.engine === engine) fail(run, error);
    } finally {
      run.busy = false;
    }
  }

  return {
    start,
    stop,
    invalidate,
    configure,
    recalibrate() {
      if (!session?.engine?.recalibrate) return;
      session.engine.recalibrate();
      invalidate();
    },
    get calibrated() {
      return session?.engine?.calibrated;
    },
    scan,
    get stage(): CameraStage {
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

export type CameraSession = ReturnType<typeof createCamera>;
