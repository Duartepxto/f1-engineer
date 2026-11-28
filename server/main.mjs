import { createSocket } from 'node:dgram';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { Telemetry, decode } from './telemetry.mjs';
import { capabilities, respond, synthesize, transcribe } from './engineer.mjs';
import { cleanProfile } from './garage.mjs';
import { default as manifest } from '../package.json' with { type: 'json' };
import { chooseScenario, demoIncident, demoSnapshot } from './demo.mjs';

const ip = '127.0.0.1';
const port = Number(process.env.HTTP_PORT ?? 4785);
const udpPort = Number(process.env.UDP_PORT ?? 20777);
const hostname = ip + ':' + port;
const origin = 'http://' + hostname;
const game = new Telemetry();
const udp = createSocket('udp4');
let udpError = '';
let audioBusy = false;
let speechJobs = 0;
let questionBusy = false;
let unsupported = null;

udp.on('message', (buffer) => {
  if (buffer.length >= 29 && buffer.readUInt16LE(0) !== 2025) {
    unsupported = { format: buffer.readUInt16LE(0), at: Date.now() };
    return;
  }
  const frame = decode(buffer);
  if (frame) {
    unsupported = null;
    game.ingest(frame);
  }
});
udp.on('error', (error) => {
  udpError = error.code === 'EADDRINUSE' ? 'A porta UDP ' + udpPort + ' já está em uso.' : 'Falha no recetor UDP.';
  console.error(udpError);
});
udp.bind(udpPort, ip);

const stateFor = (mode) => mode === 'live' ? {
  ...game.snapshot(), udpPort, udpError,
  unsupported: unsupported && Date.now() - unsupported.at < 2500 ? unsupported.format : null,
} : demoSnapshot();

const files = new Map([
  ['/', 'public/index.html'], ['/app.js', 'public/app.js'], ['/charts.js', 'public/charts.js'],
  ['/layout.js', 'public/layout.js'],
  ['/garage.js', 'public/garage.js'],
  ['/audio.js', 'public/audio.js'], ['/pcm.js', 'public/pcm.js'], ['/style.css', 'public/style.css'],
  ['/inter.woff2', 'node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'],
  ['/mono.woff2', 'node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2'],
]);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const send = (res, status, data) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
};
async function body(req, limit) {
  if (Number(req.headers['content-length']) > limit) throw new Error('Pedido demasiado grande.');
  const parts = [];
  let bytes = 0;
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > limit) throw new Error('Pedido demasiado grande.');
    parts.push(chunk);
  }
  return Buffer.concat(parts);
}

const server = createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'");
  if (req.headers.host !== hostname) return send(res, 403, { error: 'Usa ' + origin });
  try {
    const url = new URL(req.url, origin);
    const route = url.pathname;
    if (req.method === 'GET') {
      if (route === '/api/state') return send(res, 200, stateFor(url.searchParams.get('mode')));
      if (route === '/api/config') return send(res, 200, { app: 'f1-engineer', version: manifest.version, ...capabilities(), udpPort, udpError });
      const icon = route.match(/^\/icons\/([a-z][a-z0-9-]{1,40})\.svg$/);
      const file = icon ? 'node_modules/lucide-static/icons/' + icon[1] + '.svg' : files.get(route);
      if (file) {
        const content = await readFile(resolve(file)).catch(() => null);
        if (!content) return send(res, 404, { error: 'Recurso indisponível.' });
        const extension = extname(file);
        res.writeHead(200, { 'Content-Type': types[extension] + (extension === '.woff2' ? '' : '; charset=utf-8') });
        return res.end(content);
      }
    }
    if (req.method !== 'POST') return send(res, 404, { error: 'Recurso indisponível.' });
    if (req.headers.origin !== origin) return send(res, 403, { error: 'Origem inválida.' });
    if (route === '/api/stop') {
      const token = process.env.F1_CONTROL_TOKEN;
      if (!token || req.headers.authorization !== 'Bearer ' + token) return send(res, 403, { error: 'Acesso recusado.' });
      send(res, 200, { stopped: true });
      server.close();
      setTimeout(() => process.exit(0), 150);
      return;
    }
    if (route === '/api/transcribe') {
      if (audioBusy) return send(res, 409, { error: 'Já estou a transcrever uma pergunta.' });
      audioBusy = true;
      try {
        const question = await transcribe(await body(req, 480044));
        return send(res, 200, { question });
      } finally {
        audioBusy = false;
      }
    }
    if (!['/api/ask', '/api/demo', '/api/speak'].includes(route)) return send(res, 404, { error: 'Recurso indisponível.' });
    const input = JSON.parse((await body(req, route === '/api/ask' ? 12288 : 4096)).toString('utf8'));
    if (route === '/api/speak') {
      if (typeof input.text !== 'string' || !input.text.trim() || input.text.length > 400) {
        return send(res, 400, { error: 'Mensagem de áudio inválida.' });
      }
      if (speechJobs >= 2) return send(res, 409, { error: 'O rádio está a processar mensagens.' });
      speechJobs++;
      try {
        const wav = await synthesize(input.text);
        res.writeHead(200, { 'Content-Type': 'audio/wav', 'Cache-Control': 'no-store' });
        return res.end(wav);
      } finally {
        speechJobs--;
      }
    }
    if (route === '/api/demo') {
      if (input.incident === true) demoIncident();
      else chooseScenario(input.session);
      return send(res, 200, demoSnapshot());
    }
    const question = typeof input.question === 'string' ? input.question.trim().slice(0, 350) : '';
    if (!question) return send(res, 400, { error: 'Escreve ou grava uma pergunta.' });
    if (questionBusy) return send(res, 409, { error: 'O engenheiro está a responder.' });
    questionBusy = true;
    try {
      const state = stateFor(input.mode);
      const history = Array.isArray(input.history) ? input.history.slice(-4).flatMap((entry) => {
        if (!entry || !['pilot', 'engineer'].includes(entry.kind) || typeof entry.text !== 'string') return [];
        return [{ kind: entry.kind, text: entry.text.slice(0, 260) }];
      }) : [];
      const profile = cleanProfile(input.profile, state.mode === 'live' && state.connected ? state.identity : null);
      const answer = await respond(question, state, input.cloud === true, history, profile);
      const latest = stateFor(input.mode);
      if (state.epoch !== latest.epoch || (state.active && !latest.active)) {
        return send(res, 409, { error: 'A sessão mudou. Repete a pergunta.' });
      }
      return send(res, 200, answer);
    } finally {
      questionBusy = false;
    }
  } catch (error) {
    if (!res.destroyed) send(res, 400, { error: error.message || 'O pedido falhou.' });
  }
});
server.listen(port, ip, () => console.log('F1 Engineer · ' + origin + ' · UDP ' + udpPort));
if (capabilities().piper) {
  for (const text of ['Radio check. Engineer here.', 'Safety car deployed.', 'Virtual safety car.', 'Red flag.']) {
    synthesize(text).catch(() => {});
  }
}
