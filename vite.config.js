import { resolve } from 'node:path';
import { defineConfig } from 'vite-plus';

const root = resolve(import.meta.dirname, 'dist');

export default defineConfig({
  root,
  worker: { format: 'es' },
  build: {
    // dist/ contains the editable sources. Never clear it during a build.
    outDir: resolve(import.meta.dirname, 'build'),
    emptyOutDir: true,
    rolldownOptions: {
      input: [resolve(root, 'index.html'), resolve(root, 'camera-test.html')],
    },
  },
});
