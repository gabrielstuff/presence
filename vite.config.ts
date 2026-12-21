import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { resolve } from 'node:path';
import { defineConfig } from 'vite-plus';
import type { OxlintOverride } from 'vite-plus/lint';

const root = resolve(import.meta.dirname, 'src');

// Resolve the static guide before the player fallback asks for camera access.
function guideEntry(request: IncomingMessage, response: ServerResponse, next: () => void) {
  const url = request.url ?? '';
  const path = url.split('?')[0];
  if (path === '/guide') {
    response.writeHead(302, { Location: url.replace('/guide', '/guide/') });
    response.end();
    return;
  }
  if (path === '/guide/') request.url = '/guide/index.html';
  next();
}

const network = ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource'];
const storage = ['localStorage', 'sessionStorage', 'indexedDB', 'caches'];
const navigation = ['location', 'history', 'navigator', 'open'];

function restrict(files: string[], names: string[], reason: string): OxlintOverride {
  const message = reason + ' Voir doc/ARCHITECTURE.md.';
  return {
    files,
    rules: {
      'no-restricted-globals': ['error', ...names.map(name => ({ name, message }))],
      'no-restricted-properties': [
        'error',
        ...names.flatMap(property =>
          ['window', 'globalThis', 'self'].map(object => ({ object, property, message })),
        ),
      ],
    },
  };
}

export default defineConfig({
  root,
  worker: { format: 'es' },
  plugins: [
    {
      name: 'guide-entry',
      configureServer({ middlewares }) {
        middlewares.use(guideEntry);
      },
      configurePreviewServer({ middlewares }) {
        middlewares.use(guideEntry);
      },
    },
    {
      // Static hosts need a real /reglages entry even without an SPA fallback.
      name: 'settings-entry',
      apply: 'build',
      enforce: 'post',
      generateBundle(_options, bundle) {
        const index = bundle['index.html'];
        if (index?.type !== 'asset' || typeof index.source !== 'string')
          throw new Error('Entrée du lecteur introuvable.');
        const source = index.source.replace('id="debug" hidden', 'id="debug"');
        if (source === index.source) throw new Error('Panneau de réglages introuvable.');
        this.emitFile({ type: 'asset', fileName: 'reglages.html', source });
      },
    },
    {
      name: 'mediapipe-notices',
      apply: 'build',
      generateBundle() {
        const library = import.meta.resolve('@mediapipe/tasks-vision');
        for (const name of ['LICENSE', 'NOTICE']) {
          this.emitFile({
            type: 'asset',
            fileName: 'mediapipe/' + name + '.txt',
            source: readFileSync(new URL(name, library)),
          });
        }
      },
    },
  ],
  build: {
    outDir: resolve(import.meta.dirname, 'build'),
    emptyOutDir: true,
    rolldownOptions: {
      input: [resolve(root, 'index.html'), resolve(root, 'camera-test.html')],
    },
  },
  lint: {
    options: { typeAware: true },
    categories: { correctness: 'error' },
    rules: {
      'typescript/no-explicit-any': 'error',
      'typescript/no-unsafe-assignment': 'error',
      'typescript/no-unsafe-argument': 'error',
      'typescript/no-unsafe-call': 'error',
      'typescript/no-unsafe-member-access': 'error',
      'typescript/no-unsafe-return': 'error',
      'typescript/no-unsafe-function-type': 'error',
      'typescript/no-unsafe-type-assertion': 'error',
      'typescript/no-non-null-assertion': 'error',
      'typescript/no-require-imports': 'error',
      'typescript/ban-ts-comment': [
        'error',
        { 'ts-expect-error': true, 'ts-ignore': true, 'ts-nocheck': true },
      ],
    },
    overrides: [
      restrict(
        ['src/pages/**/*.ts'],
        [...network, ...storage],
        'La page assemble les modules. Confiez le chargement et la persistance à un orchestrateur.',
      ),
      restrict(
        ['src/operators/**/*.ts'],
        network,
        'Un opérateur relie les interactions. Injectez le chargement depuis un orchestrateur.',
      ),
      restrict(
        ['src/presenters/**/*.ts'],
        [...network, ...storage, ...navigation],
        'Une vue reçoit les données à afficher. Remontez les actions à son opérateur.',
      ),
    ],
  },
});
