let detector;
self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'init') {
      const probe = new OffscreenCanvas(1, 1).getContext('webgl2');
      if (!probe) throw Error('WebGL2 hors écran indisponible : utilisation du fil principal');
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      const { createDetector } = await import('./detector.js');
      detector = await createDetector(data.mode);
      postMessage({ type: 'ready', delegate: detector.delegate });
    } else if (data.type === 'frame') {
      try {
        postMessage({
          type: 'result',
          ...detector.detect(data.bitmap, data.timestamp),
          timestamp: data.timestamp,
        });
      } finally {
        data.bitmap.close();
      }
    }
  } catch (error) {
    postMessage({ type: 'error', message: error.message });
  }
};
