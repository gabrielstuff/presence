import { defineConfig } from '@playwright/test';
import { resolve } from 'node:path';

const port = 18765;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  forbidOnly: true,
  testMatch: '**/*.spec.ts',
  outputDir: 'fixtures/results',
  workers: 1, // Real inference on software WebGL is CPU intensive.
  timeout: 120_000,
  expect: { timeout: 10_000 },
  use: { baseURL, screenshot: 'only-on-failure' },
  webServer: {
    cwd: resolve(import.meta.dirname, '..'),
    command: `npm run preview -- --host 127.0.0.1 --port ${port} --strictPort`,
    url: baseURL,
  },
  projects: [
    {
      name: 'chrome',
      use: {
        browserName: 'chromium',
        channel: 'chrome',
        launchOptions: { args: ['--enable-unsafe-swiftshader', '--use-fake-device-for-media-stream'] },
      },
    },
    {
      name: 'webkit',
      use: {
        browserName: 'webkit',
        launchOptions: {
          env: { ...process.env, LIBGL_ALWAYS_SOFTWARE: '1', WEBKIT_DISABLE_COMPOSITING_MODE: '1' },
        },
      },
    },
  ],
});
