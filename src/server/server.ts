// Serviço local: recebe UDP do F1 25, mantém o estado e serve a interface por HTTP + WebSocket.
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { createSocket, type Socket } from 'node:dgram';
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, extname, normalize } from 'node:path';
import { WebSocketServer, WebSocket } from 'ws';
import { decodePacket, peekHeader, PacketId } from './udp/packets';
import { TelemetryState } from './state/telemetry';
import { RuleEngineer } from './engineer/rules';
import { CloudEngineer } from './engineer/cloud';
import { Simulator } from './sources/simulator';
import { review } from './sources/review';
import { Recorder, Replayer, listRecordings, deleteRecordings } from './sources/recording';
import { SettingsStore } from './settings';
import { configureGame, readUdpConfig } from './game-config';
import { TRACKS, SESSION_NAMES } from '../shared/f1';
import type { ClientMessage, LinkStatus, ServerMessage, Settings, SourceKind, Trace } from '../shared/types';

export interface ServerOptions { dataDir: string; uiDir?: string; httpPort?: number; host?: string; anyPortIfBusy?: boolean }

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff', '.json': 'application/json', '.ico': 'image/x-icon',
};

export async function startServer(opts: ServerOptions) {
  const httpPort = opts.httpPort ?? 4785;
  const settings = new SettingsStore(opts.dataDir);
  const recDir = join(opts.dataDir, 'recordings');
  const refDir = join(opts.dataDir, 'references');
  mkdirSync(refDir, { recursive: true });

  const state = new TelemetryState();
  const engineer = new RuleEngineer(() => settings.value);
  const cloud = new CloudEngineer(() => settings.value);
  const sim = new Simulator();
  const recorder = new Recorder(recDir);
  const replayer = new Replayer();

  const applySettingsToState = () => { state.settings = { deltaRef: settings.value.deltaRef, pitLossS: settings.value.pitLossS }; };
  applySettingsToState();

  // referência "melhor de sempre" por pista
  const loadAlltime = (trackId: number) => {
    const f = join(refDir, `track-${trackId}.json`);
    try { state.alltimeRef = existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as Trace) : null; } catch { state.alltimeRef = null; }
  };
  state.onAlltimeCandidate = (trackId, trace) => {
    try { writeFileSync(join(refDir, `track-${trackId}.json`), JSON.stringify(trace)); } catch { /* sem espaço ou permissões */ }
  };
  // traçado medido no jogo, por pista: fica guardado para as próximas sessões
  const mapDir = join(opts.dataDir, 'maps');
  mkdirSync(mapDir, { recursive: true });
  const loadMap = (trackId: number) => {
    try { state.savedMap = JSON.parse(readFileSync(join(mapDir, `track-${trackId}.json`), 'utf8')); } catch { state.savedMap = null; }
  };
  state.onMapMeasured = (trackId, points) => {
    if (source === 'sim') return;
    try { writeFileSync(join(mapDir, `track-${trackId}.json`), JSON.stringify(points)); } catch { /* sem espaço ou permissões */ }
  };
  let lastTrackId: number | null = null;

  state.hooks = {
    onEvent: (ev, s) => engineer.onEvent(ev, s),
    onLapClosed: (info, s) => engineer.onLapClosed(info, s),
    onSessionStart: () => { engineer.resetSession(); lastTrackId = null; },
  };

  // ---------- receção ----------
  let source: SourceKind = settings.value.source;
  let packets = 0;
  let hz = 0;
  let lastPacket = 0;
  let wrongFormat: number | null = null;
  let recordingSession: string | null = null;

  const ingest = (buf: Buffer, fromLive: boolean) => {
    const r = decodePacket(buf);
    if (!r.ok) {
      if (r.reason === 'format') wrongFormat = r.format ?? null;
      return;
    }
    wrongFormat = null;
    lastPacket = Date.now();
    if (r.packet.id === PacketId.CarTelemetry) packets++;
    state.ingest(r.packet);
    if (state.session && state.session.trackId !== lastTrackId) { lastTrackId = state.session.trackId; loadAlltime(lastTrackId); if (source !== 'sim') loadMap(lastTrackId); }
    if (fromLive && settings.value.data.saveTelemetry) {
      const uid = state.sessionUID;
      if (uid && uid !== recordingSession && state.session) {
        recordingSession = uid;
        const d = new Date();
        const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}h${String(d.getMinutes()).padStart(2, '0')}`;
        recorder.start(`${stamp} ${TRACKS[state.session.trackId]?.name ?? 'Pista'} ${SESSION_NAMES[state.session.sessionType] ?? ''}`.trim());
      }
      recorder.write(buf);
    }
  };

  let udp: Socket | null = null;
  const openUdp = () => {
    udp?.close();
    udp = createSocket({ type: 'udp4', reuseAddr: true });
    udp.on('message', (msg) => { if (source === 'live') ingest(msg, true); });
    udp.on('error', (e) => { console.error('[udp]', e.message); });
    udp.bind(settings.value.udp.port, '0.0.0.0');
  };
  openUdp();

  const setSource = (next: SourceKind, file?: string, simKind?: 'treinos' | 'quali' | 'corrida') => {
    sim.stop();
    replayer.stop();
    recorder.stop();
    recordingSession = null;
    state.reset();
    state.simulatedFlag = null;
    source = next;
    if (next === 'sim') sim.start((b) => ingest(b, false), { kind: simKind ?? 'corrida' });
    if (next === 'replay' && file) {
      replayer.load(join(recDir, file));
      replayer.play((b) => ingest(b, false));
    }
    if (next !== settings.value.source && next !== 'replay') settings.update({ source: next });
  };
  setSource(source === 'replay' ? 'live' : source);

  setInterval(() => { hz = packets; packets = 0; }, 1000);
  setInterval(() => engineer.tick(state), 500);

  const link = (): LinkStatus => ({
    source,
    receiving: Date.now() - lastPacket < 2000,
    hz,
    lastPacketAgoMs: lastPacket ? Date.now() - lastPacket : null,
    wrongFormat,
    port: settings.value.udp.port,
    recording: recorder.file ? recorder.file.split(/[\\/]/).pop() ?? null : null,
    replay: source === 'replay' ? { file: replayer.file, progress: replayer.progress, paused: replayer.paused, speed: replayer.speed } : null,
  });

  // ---------- HTTP ----------
  const json = (res: ServerResponse, code: number, body: unknown) => {
    res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(JSON.stringify(body));
  };
  const body = (req: IncomingMessage) => new Promise<any>((resolve, reject) => {
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > 2e6) req.destroy(); });
    req.on('end', () => { try { resolve(data ? JSON.parse(data) : {}); } catch (e) { reject(e); } });
    req.on('error', reject);
  });

  const http = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://local');
    const p = url.pathname;
    try {
      if (p === '/api/settings' && req.method === 'GET') return json(res, 200, settings.public());
      if (p === '/api/settings' && req.method === 'PUT') {
        const patch = (await body(req)) as Partial<Settings>;
        if (patch.ai && (patch.ai.apiKey === '••••' || patch.ai.apiKey === undefined)) patch.ai = { ...patch.ai, apiKey: settings.value.ai.apiKey };
        const portBefore = settings.value.udp.port;
        settings.update(patch);
        applySettingsToState();
        if (!settings.value.data.saveTelemetry) { recorder.stop(); recordingSession = null; }
        if (settings.value.udp.port !== portBefore) openUdp();
        broadcast({ type: 'settings', data: settings.public() });
        return json(res, 200, settings.public());
      }
      if (p === '/api/review' && req.method === 'GET') {
        const file = listRecordings(recDir).find(r => r.file === url.searchParams.get('file'));
        if (!file) return json(res, 404, { error: 'Gravação não encontrada.' });
        const controller = new AbortController();
        res.on('close', () => controller.abort());
        return json(res, 200, await review(recDir, file, controller.signal));
      }
      if (p === '/api/recordings' && req.method === 'GET') return json(res, 200, listRecordings(recDir));
      if (p === '/api/recordings' && req.method === 'DELETE') { recorder.stop(); recordingSession = null; return json(res, 200, { deleted: deleteRecordings(recDir) }); }
      if (p === '/api/source' && req.method === 'POST') {
        const b = await body(req);
        setSource(b.source, b.file, b.kind);
        return json(res, 200, link());
      }
      if (p === '/api/game-config' && req.method === 'GET') return json(res, 200, readUdpConfig());
      if (p === '/api/game-config' && req.method === 'POST') return json(res, 200, configureGame(settings.value.udp));
      if (p === '/api/heavy') return json(res, 200, state.heavy());
      if (p === '/api/health') return json(res, 200, { ok: true, link: link() });
      if (p.startsWith('/api/')) return json(res, 404, { error: 'Não encontrado' });
      // ficheiros da interface
      if (!opts.uiDir) { res.writeHead(404); return res.end('Interface não compilada. Corre "npm run dev".'); }
      const rel = normalize(decodeURIComponent(p)).replace(/^([/\\])+/, '');
      let file = join(opts.uiDir, rel || 'index.html');
      if (!file.startsWith(opts.uiDir) || !existsSync(file) || extname(file) === '') file = join(opts.uiDir, 'index.html');
      res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
      res.end(readFileSync(file));
    } catch (e) {
      json(res, 500, { error: (e as Error).message });
    }
  });

  // ---------- WebSocket ----------
  const wss = new WebSocketServer({ server: http, path: '/ws' });
  const broadcast = (m: ServerMessage) => {
    const s = JSON.stringify(m);
    for (const c of wss.clients) if (c.readyState === WebSocket.OPEN && c.bufferedAmount < 2e6) c.send(s);
  };
  wss.on('connection', (ws) => {
    ws.send(JSON.stringify({ type: 'settings', data: settings.public() } satisfies ServerMessage));
    ws.send(JSON.stringify({ type: 'heavy', data: state.heavy() } satisfies ServerMessage));
    ws.on('message', async (raw) => {
      let m: ClientMessage;
      try { m = JSON.parse(String(raw)); } catch { return; }
      switch (m.type) {
        case 'ask': {
          const text = m.text.slice(0, 500);
          state.pushRadio({ kind: 'driver', priority: 0, text });
          const local = engineer.answer(text, state);
          const reply = await cloud.answer(text, state, local).catch(() => null);
          state.pushRadio({ kind: 'answer', priority: 2, text: reply ?? local, speak: true });
          break;
        }
        case 'radio-ack':
          state.radio = state.radio.map((r) => (r.id === m.id ? { ...r, suggestion: undefined } : r));
          break;
        case 'preview-penalty':
          if (source === 'sim') state.previewPenalty();
          break;
        case 'simulate-flag':
          if (source === 'sim') sim.setFlag(m.flag);
          else state.simulatedFlag = m.flag === 'green' ? null : m.flag;
          break;
        case 'source':
          setSource(m.source, m.file);
          break;
        case 'replay-control':
          if (m.action === 'pause') replayer.paused = true;
          if (m.action === 'play') replayer.paused = false;
          if (m.action === 'speed' && m.value) replayer.speed = m.value;
          if (m.action === 'seek' && m.value !== undefined) { state.reset(); replayer.seek(m.value, (b) => ingest(b, false)); }
          break;
      }
    });
  });

  let heavySent = -1;
  let heavyAt = 0;
  setInterval(() => {
    if (!wss.clients.size) return;
    broadcast({ type: 'snapshot', data: state.snapshot(link()) });
    const now = Date.now();
    // dados pesados (mapa, voltas por distância): quando mudam ou 2 vezes por segundo
    if (state.heavyVersion !== heavySent || now - heavyAt > 500) {
      heavySent = state.heavyVersion;
      heavyAt = now;
      broadcast({ type: 'heavy', data: state.heavy() });
    }
  }, 1000 / 30);

  // Só aceita ligações deste PC, a não ser que se peça outro endereço (HOST=0.0.0.0 para um tablet na rede).
  const host = opts.host ?? '127.0.0.1';
  const listen = (port: number) => new Promise<number>((resolve, reject) => {
    const onErr = (e: Error) => { http.off('listening', onOk); reject(e); };
    const onOk = () => { http.off('error', onErr); resolve((http.address() as { port: number }).port); };
    http.once('error', onErr).once('listening', onOk).listen(port, host);
  });
  let boundPort: number;
  try { boundPort = await listen(httpPort); } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EADDRINUSE' || !opts.anyPortIfBusy) throw e;
    boundPort = await listen(0);
  }
  return {
    port: boundPort,
    close: () => { sim.stop(); replayer.stop(); recorder.stop(); udp?.close(); wss.close(); http.close(); },
    state,
    settings,
  };
}

export { peekHeader };
