// MediaPipe loads WASM via importScripts, which requires a classic worker.
// Inline type imports keep Vite from emitting `export {}` in development.
type WorkerRequest = import('./detection-types.ts').WorkerRequest;
type WorkerResponse = import('./detection-types.ts').WorkerResponse;
let detector: import('./detector.ts').Detector | undefined;

function respond(message: WorkerResponse) {
  postMessage(message);
}

self.onmessage = async ({ data }: MessageEvent<WorkerRequest>) => {
  try {
    if (data.type === 'init') {
      const probe = new OffscreenCanvas(1, 1).getContext('webgl2');
      if (!probe) throw new Error('WebGL2 hors écran indisponible.');
      const info = probe.getExtension('WEBGL_debug_renderer_info');
      const renderer: unknown = info && probe.getParameter(info.UNMASKED_RENDERER_WEBGL);
      probe.getExtension('WEBGL_lose_context')?.loseContext();

      const { createDetector, preferredDelegate } = await import('./detector.ts');
      detector = await createDetector(data.mode, undefined, preferredDelegate(renderer));
      respond({ type: 'ready', delegate: detector.delegate });
    } else if (data.type === 'frame') {
      if (!detector) throw new Error('Détecteur non initialisé.');
      respond({ type: 'result', ...detector.detect(data.bitmap, data.timestamp) });
    }
  } catch (error) {
    respond({ type: 'error', message: error instanceof Error ? error.message : String(error) });
  } finally {
    if (data.type === 'frame') data.bitmap.close();
  }
};
