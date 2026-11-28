import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import manifest from '../package.json' with { type: 'json' };

const { version } = manifest;
const root = fileURLToPath(new URL('../', import.meta.url));
const packed = existsSync(join(root, 'runtime/node.exe'));
const installRoot = packed ? resolve(process.env.F1_INSTALL_ROOT || join(process.env.LOCALAPPDATA, 'F1Engineer')) : root;
const settings = join(installRoot, packed ? 'settings.env' : '.env');
if (existsSync(settings)) process.loadEnvFile(settings);
const port = Number(process.env.HTTP_PORT ?? 4785);
const origin = 'http://127.0.0.1:' + port;
let token;
const noBrowser = process.argv.includes('--no-browser');

function controlToken() {
  const file = join(installRoot, 'control.token');
  if (!existsSync(file)) {
    try { writeFileSync(file, randomBytes(32).toString('hex'), { flag: 'wx' }); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
  }
  return readFileSync(file, 'utf8').trim();
}

async function config() {
  try {
    const response = await fetch(origin + '/api/config', { signal: AbortSignal.timeout(850) });
    return response.ok ? await response.json() : null;
  } catch { return null; }
}

async function stopPrevious() {
  const response = await fetch(origin + '/api/stop', {
    method: 'POST', headers: { Origin: origin, Authorization: 'Bearer ' + token },
    signal: AbortSignal.timeout(2000),
  });
  if (!response.ok) throw new Error('Fecha a versão anterior do F1 Engineer antes de abrir esta.');
  for (let attempt = 0; attempt < 20; attempt++) {
    if (!(await config())) return;
    await delay(150);
  }
  throw new Error('A versão anterior continua a usar a porta ' + port + '.');
}

async function launch() {
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('HTTP_PORT inválida.');
  if (packed) {
    mkdirSync(installRoot, { recursive: true });
    token = controlToken();
  }
  let running = await config();
  if (running && (running.app !== 'f1-engineer' || running.version !== version)) {
    if (!token || running.app !== 'f1-engineer') {
      throw new Error('A porta ' + port + ' já está a ser usada. Fecha o serviço anterior e tenta de novo.');
    }
    await stopPrevious();
    running = null;
  }
  if (!running) {
    const logPath = join(installRoot, packed ? 'service.log' : 'tools/service.log');
    if (!packed) mkdirSync(join(root, 'tools'), { recursive: true });
    const log = openSync(logPath, 'w');
    let error;
    let stopped = false;
    try {
      const server = spawn(process.execPath, [join(root, 'server/main.mjs')], {
        cwd: root, detached: true, windowsHide: true, stdio: ['ignore', log, log],
        env: { ...process.env, ...(packed ? {
          F1_CONTROL_TOKEN: token,
          F1_DATA_DIR: resolve(process.env.F1_DATA_DIR || join(installRoot, 'data')),
        } : {}) },
      });
      server.on('error', (cause) => { error = cause; });
      server.on('exit', () => { stopped = true; });
      server.unref();
    } finally {
      closeSync(log);
    }
    for (let attempt = 0; attempt < 30; attempt++) {
      running = await config();
      if (running?.app === 'f1-engineer' && running.version === version) break;
      if (error || stopped) throw new Error('O serviço terminou. Consulta ' + logPath);
      await delay(200);
    }
    if (running?.app !== 'f1-engineer' || running.version !== version) throw new Error('O serviço não respondeu em ' + origin + '. Consulta ' + logPath);
  }
  console.log('F1 Engineer ' + version + ' · ' + origin + ' · UDP ' + running.udpPort);
  if (running.udpError) console.error(running.udpError);
  if (noBrowser) return;
  const edge = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles]
    .filter(Boolean).map((base) => join(base, 'Microsoft/Edge/Application/msedge.exe')).find(existsSync);
  const browser = edge ? spawn(edge, ['--app=' + origin], { detached: true, stdio: 'ignore', windowsHide: true })
    : spawn('rundll32.exe', ['url.dll,FileProtocolHandler', origin], { detached: true, stdio: 'ignore', windowsHide: true });
  browser.on('error', () => console.error('Abre ' + origin + ' no browser.'));
  browser.unref();
}

launch().catch((error) => { console.error(error.message); process.exitCode = 1; });
