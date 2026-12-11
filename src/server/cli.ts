// Arranque do serviço sem Electron: `npm run server` e abre http://127.0.0.1:4785.
import { join, resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { startServer } from './server';

const dataDir = process.env.F1E_DATA ?? join(process.env.APPDATA ?? join(homedir(), '.config'), 'F1 Engineer');
const uiDir = resolve('dist/ui');
const port = Number(process.env.HTTP_PORT ?? 4785);

const srv = await startServer({ dataDir, uiDir: existsSync(uiDir) ? uiDir : undefined, httpPort: port, host: process.env.HOST });
console.log(`F1 Engineer a correr em http://127.0.0.1:${srv.port} · UDP ${srv.settings.value.udp.port} · dados em ${dataDir}`);
