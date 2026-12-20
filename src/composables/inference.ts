import { createDetector } from './detector.ts';
import type { ModeId } from './presence-policy.ts';
import type { DetectionEngine, WorkerRequest, WorkerResponse, WorkerSuccess } from './detection-types.ts';

export function asError(cause: unknown): Error {
  return cause instanceof Error ? cause : new Error(String(cause));
}

// The camera submits one frame at a time, so each reply belongs to the only
// outstanding request. Closing the worker also settles that request.
async function openWorker(mode: ModeId, signal: AbortSignal) {
  const worker = new Worker(new URL('./detection-worker.ts', import.meta.url));
  let pending: { resolve(value: WorkerSuccess): void; reject(error: Error): void } | undefined;
  let failure: Error | undefined;

  function close(error = new Error('Détection arrêtée.')) {
    if (failure) return;
    failure = error;
    worker.terminate();
    pending?.reject(error);
    signal.removeEventListener('abort', abort);
  }
  const abort = () => close(asError(signal.reason));
  signal.addEventListener('abort', abort, { once: true });
  worker.onerror = event => close(new Error(event.message || 'Erreur du worker.'));
  worker.onmessageerror = () => close(new Error('Réponse du worker illisible.'));
  worker.onmessage = ({ data }: MessageEvent<WorkerResponse>) => {
    if (data.type === 'error') close(new Error(data.message));
    else pending?.resolve(data);
  };

  function request(message: WorkerRequest, timeout: number) {
    const timer = setTimeout(() => close(new Error('Délai du worker dépassé.')), timeout);
    return new Promise<WorkerSuccess>((resolve, reject) => {
      pending = { resolve, reject };
      worker.postMessage(message, message.type === 'frame' ? [message.bitmap] : []);
    }).finally(() => {
      clearTimeout(timer);
      pending = undefined;
    });
  }

  try {
    const ready = await request({ type: 'init', mode }, 45000);
    if (ready.type !== 'ready') throw new Error('Initialisation du worker invalide.');
    return {
      backend: 'Worker · ' + ready.delegate,
      async detect(video: HTMLVideoElement, timestamp: number) {
        const bitmap = await createImageBitmap(video);
        try {
          if (failure) throw failure;
          const response = await request({ type: 'frame', bitmap, timestamp }, 5000);
          if (response.type !== 'result') throw new Error('Résultat du worker invalide.');
          return response;
        } finally {
          // The worker closes transferred bitmaps. Retain no image if transfer failed.
          bitmap.close();
        }
      },
      close,
    };
  } catch (error) {
    close(asError(error));
    throw error;
  }
}

// A session owns its detector. A late model download must never replace a
// newer session's engine, even when the browser can't cancel the download.
export async function openEngine(
  mode: ModeId,
  signal: AbortSignal,
  onFallback: (error: Error) => void,
): Promise<DetectionEngine> {
  async function mainThread(): Promise<DetectionEngine> {
    const detector = await createDetector(mode);
    if (signal.aborted) {
      detector.close();
      throw signal.reason;
    }
    signal.addEventListener('abort', detector.close, { once: true });
    return { backend: 'Fil principal · ' + detector.delegate, detect: detector.detect };
  }

  if (!globalThis.Worker || !globalThis.OffscreenCanvas || !globalThis.createImageBitmap) {
    return mainThread();
  }
  let worker: Awaited<ReturnType<typeof openWorker>>;
  try {
    worker = await openWorker(mode, signal);
  } catch (error) {
    if (signal.aborted) throw error;
    onFallback(asError(error));
    return mainThread();
  }

  let engine: DetectionEngine = worker;
  return {
    get backend() {
      return engine.backend;
    },
    async detect(video, timestamp) {
      try {
        return await engine.detect(video, timestamp);
      } catch (error) {
        if (signal.aborted || engine !== worker) throw error;
        const failure = asError(error);
        worker.close(failure);
        onFallback(failure);
        engine = await mainThread();
        // Wait for a new frame rather than reusing the failed frame's timestamp.
        return null;
      }
    },
  };
}
