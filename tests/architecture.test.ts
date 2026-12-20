import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { posix, sep } from 'node:path';
import test from 'node:test';
import { parseSync, Visitor } from 'vite-plus';

const allowed: Record<string, string[]> = {
  pages: ['orchestrators', 'operators'],
  orchestrators: ['orchestrators', 'operators', 'presenters', 'composables'],
  operators: ['operators', 'presenters', 'composables'],
  presenters: ['presenters'],
  composables: ['composables'],
};

function checkDependency(file: string, request: string) {
  const layer = file.split('/')[1];
  const target = posix.join(posix.dirname(file), request);
  if (layer === 'composables' && (request === '@mediapipe/tasks-vision' || target === 'package.json')) return;
  const [folder, destination] = target.split('/');
  assert.ok(
    request.startsWith('.') && folder === 'src' && allowed[layer].includes(destination),
    `${file} → ${request} · Cette dépendance court-circuite les couches. Utiliser ${allowed[layer].join(' ou ')}. Voir doc/ARCHITECTURE.md.`,
  );
}

function checkSource(file: string, source: string) {
  const { comments, errors, program } = parseSync(file, source);
  assert.deepEqual(errors, [], file);
  for (const comment of comments) {
    assert.doesNotMatch(
      comment.value,
      /\b(?:oxlint|eslint)-disable\b/,
      `${file} · Corriger le diagnostic sans désactiver le lint.`,
    );
  }
  if (file.endsWith('.test.ts')) {
    new Visitor({
      MemberExpression({ object, property }) {
        if (object.type !== 'Identifier' || object.name !== 'test' || property.type !== 'Identifier') return;
        assert.ok(
          !['skip', 'only', 'todo'].includes(property.name),
          `${file} · Restaurer tous les tests unitaires.`,
        );
      },
    }).visit(program);
  }
  if (!file.startsWith('src/')) return;
  assert.ok(
    Object.hasOwn(allowed, file.split('/')[1]),
    `${file} · Choisir une couche dans doc/ARCHITECTURE.md.`,
  );
  const check = (request: string) => checkDependency(file, request);
  const literal = `${file} · Utiliser un chemin d’import littéral pour contrôler la dépendance.`;
  new Visitor({
    ImportDeclaration({ source }) {
      check(source.value);
    },
    ExportNamedDeclaration({ source }) {
      if (source) check(source.value);
    },
    ExportAllDeclaration({ source }) {
      check(source.value);
    },
    TSImportType({ source }) {
      check(source.value);
    },
    ImportExpression({ source }) {
      assert.ok(source.type === 'Literal' && typeof source.value === 'string', literal);
      check(source.value);
    },
    NewExpression({ callee, arguments: args }) {
      if (callee.type !== 'Identifier' || !['Worker', 'SharedWorker'].includes(callee.name)) return;
      const [url] = args;
      const target =
        url?.type === 'NewExpression' && url.callee.type === 'Identifier' && url.callee.name === 'URL'
          ? url.arguments[0]
          : url;
      assert.ok(target?.type === 'Literal' && typeof target.value === 'string', literal);
      check(target.value);
    },
  }).visit(program);
}

// Parse real comments and imports. Strings, shaders and test names are not TypeScript directives.
await test('all sources use TypeScript and preserve the lint checks and layer boundaries', () => {
  const paths = globSync(['{src,scripts,tests}/**/*.{js,mjs,cjs,jsx,ts,mts,cts,tsx}', 'vite.config.ts'], {
    exclude: ['tests/fixtures/**'],
  });
  assert.ok(paths.length > 0);
  for (const path of paths) {
    const file = path.split(sep).join('/');
    assert.ok(file.endsWith('.ts'), `${file} · Écrire ce module en TypeScript strict.`);
    checkSource(file, readFileSync(path, 'utf8'));
  }
});

await test('imports, re-exports, type references and workers respect the same boundaries', () => {
  const page = 'src/pages/main.ts';
  assert.throws(() => checkSource(page, "import '../presenters/dom.ts';"), /ARCHITECTURE/);
  const view = 'src/presenters/card.ts';
  for (const dependency of [
    "export * from '../composables/config.ts';",
    "type Settings = import('../composables/config.ts').Config;",
    "void import('../composables/config.ts');",
    "new Worker(new URL('../composables/detection-worker.ts', import.meta.url));",
  ]) {
    assert.throws(() => checkSource(view, dependency), /ARCHITECTURE/);
  }
});
