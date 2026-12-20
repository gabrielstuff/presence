import { execFileSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import manifest from '../package.json' with { type: 'json' };

// Run with Node alone. A first launch cannot depend on an installed package.
const installedLock = join('node_modules', '.package-lock.json');
const needsInstall =
  !existsSync(installedLock) ||
  statSync('package-lock.json').mtimeMs > statSync(installedLock).mtimeMs ||
  Object.keys(manifest.devDependencies).some(name => !existsSync(join('node_modules', name, 'package.json')));

if (needsInstall) {
  const npm = process.env.npm_execpath;
  if (!npm) throw new Error('Démarre Présence avec npm start depuis le dossier du projet.');
  console.log('Installation des dépendances de Présence…');
  execFileSync(process.execPath, [npm, 'ci'], { stdio: 'inherit' });
}
