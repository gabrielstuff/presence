const { defineConfig } = require('@playwright/test');

const port = 18765;
const baseURL = `http://127.0.0.1:${port}`;
const python = process.platform === 'win32' ? 'py' : 'python3';

module.exports = defineConfig({
  testMatch: '**/*.spec.cjs',
  outputDir: 'fixtures/results',
  workers: 1, // Real inference on software WebGL is CPU intensive.
  timeout: 120_000,
  expect: { timeout: 10_000 },
  use: { baseURL, screenshot: 'only-on-failure' },
  webServer: {
    command: `${python} -m http.server ${port} --bind 127.0.0.1 --directory ../dist`,
    url: baseURL,
    stderr: 'ignore',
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
