// Junta o processo principal do Electron (e o serviço) em dist-electron/*.cjs.
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)));
const common = {
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  external: ['electron', 'bufferutil', 'utf-8-validate'],
  sourcemap: false,
  logLevel: 'info',
  define: { 'process.env.npm_package_version': JSON.stringify(pkg.version) },
};

await build({ ...common, entryPoints: ['src/main/main.ts'], outfile: 'dist-electron/main.cjs' });
await build({ ...common, entryPoints: ['src/main/preload.ts'], outfile: 'dist-electron/preload.cjs' });
