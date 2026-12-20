let detector;

self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'init') {
      const probe = new OffscreenCanvas(1, 1).getContext('webgl2');
      if (!probe) throw new Error('WebGL2 hors écran indisponible.');
      probe.getExtension('WEBGL_lose_context')?.loseContext();

      const { createDetector } = await import('./detector.js');
      detector = await createDetector(data.mode);
      postMessage({ type: 'ready', delegate: detector.delegate });
    } else if (data.type === 'frame') {
      postMessage({ type: 'result', ...detector.detect(data.bitmap, data.timestamp) });
    }
  } catch (error) {
    postMessage({ type: 'error', message: error.message });
  } finally {
    data.bitmap?.close();
  }
};
