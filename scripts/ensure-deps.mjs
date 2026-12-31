// Runs before `npm start`: installs dependencies on first run so the whole
// project starts with one command.
import { existsSync } from 'node:fs';
import { execSync } from 'node:child_process';

if (!existsSync(new URL('../node_modules/three/package.json', import.meta.url)) || !existsSync(new URL('../node_modules/vite/package.json', import.meta.url))) {
  console.log('Installing dependencies (first run only)...');
  execSync('npm install --no-audit --no-fund', { stdio: 'inherit', cwd: new URL('..', import.meta.url) });
}
