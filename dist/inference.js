import { createDetector } from './detector.js';

// The camera submits one frame at a time, so each reply belongs to the only
// outstanding request. Closing the worker also settles that request.
async function openWorker(mode, signal) {
  const worker = new Worker(new URL('./detection-worker.js', import.meta.url));
  let pending;
  let failure;

  function close(error = new Error('Détection arrêtée.')) {
    failure = error;
    worker.terminate();
    pending?.reject(error);
    signal.removeEventListener('abort', abort);
  }
  const abort = () => close(signal.reason);
  signal.addEventListener('abort', abort, { once: true });
  worker.onerror = event => close(new Error(event.message || 'Erreur du worker.'));
  worker.onmessageerror = () => close(new Error('Réponse du worker illisible.'));
  worker.onmessage = ({ data }) => {
    if (data.type === 'error') close(new Error(data.message));
    else pending?.resolve(data);
  };

  function request(message, transfer, timeout) {
    const timer = setTimeout(() => close(new Error('Délai du worker dépassé.')), timeout);
    return new Promise((resolve, reject) => {
      pending = { resolve, reject };
      worker.postMessage(message, transfer);
    }).finally(() => {
      clearTimeout(timer);
      pending = null;
    });
  }

  try {
    const { delegate } = await request({ type: 'init', mode }, [], 45000);
    return {
      backend: 'Worker · ' + delegate,
      async detect(video, timestamp) {
        const bitmap = await createImageBitmap(video);
        try {
          if (failure) throw failure;
          return await request({ type: 'frame', bitmap, timestamp }, [bitmap], 5000);
        } finally {
          // The worker closes transferred bitmaps. Retain no image if transfer failed.
          bitmap.close();
        }
      },
      close,
    };
  } catch (error) {
    close(error);
    throw error;
  }
}

// A session owns its detector. A late model download must never replace a
// newer session's engine, even when the browser can't cancel the download.
export async function openEngine(mode, signal, onFallback) {
  async function mainThread() {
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
  let worker;
  try {
    worker = await openWorker(mode, signal);
  } catch (error) {
    if (signal.aborted) throw error;
    onFallback(error);
    return mainThread();
  }

  let engine = worker;
  return {
    get backend() {
      return engine.backend;
    },
    async detect(video, timestamp) {
      try {
        return await engine.detect(video, timestamp);
      } catch (error) {
        if (signal.aborted || engine !== worker) throw error;
        worker.close(error);
        onFallback(error);
        engine = await mainThread();
        // Wait for a new frame rather than reusing the failed frame's timestamp.
        return null;
      }
    },
  };
}
