// Estado da interface: recebe o serviço por WebSocket e guarda um histórico curto
// (últimos segundos) para os widgets ao vivo.
import { create } from 'zustand';
import type { Snapshot, HeavyData, Settings, ServerMessage, ClientMessage, Wheels } from '../shared/types';

export interface LiveSample { t: number; thr: number; brk: number; steer: number; lat: number; lon: number; slipRatio: Wheels; slipAngle: Wheels }

interface Store {
  connected: boolean;
  snap: Snapshot | null;
  heavy: HeavyData | null;
  settings: Settings | null;
  live: LiveSample[];
  peakG: number;
  send(m: ClientMessage): void;
  saveSettings(patch: Partial<Settings>): Promise<void>;
}

let ws: WebSocket | null = null;
const LIVE_MS = 8000;

export const useStore = create<Store>((set, get) => ({
  connected: false,
  snap: null,
  heavy: null,
  settings: null,
  live: [],
  peakG: 0,
  send(m) {
    if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m));
  },
  async saveSettings(patch) {
    const res = await fetch('/api/settings', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(patch) });
    if (res.ok) set({ settings: await res.json() });
  },
}));

/** O traçado quase nunca muda: manter o mesmo objeto evita redesenhar o mapa a cada mensagem. */
function setHeavy(heavy: HeavyData) {
  const old = useStore.getState().heavy?.map;
  if (old && heavy.map?.key === old.key) heavy.map = old;
  useStore.setState({ heavy });
}

function onMessage(m: ServerMessage) {
  if (m.type === 'snapshot') {
    const snap = m.data;
    const car = snap.car;
    const st = useStore.getState();
    let live = st.live;
    let peakG = st.peakG;
    if (car) {
      const now = Date.now();
      live = live.length && now - live[0].t > LIVE_MS ? live.slice(1) : live.slice();
      live.push({ t: now, thr: car.throttle * 100, brk: car.brake * 100, steer: car.steer, lat: car.g.lat, lon: car.g.lon, slipRatio: car.slipRatio, slipAngle: car.slipAngle });
      while (live.length && now - live[0].t > LIVE_MS) live.shift();
      peakG = Math.max(peakG, Math.hypot(car.g.lat, car.g.lon));
    }
    if (st.snap?.session?.uid !== snap.session?.uid) peakG = 0;
    useStore.setState({ snap, live, peakG });
  } else if (m.type === 'heavy') {
    setHeavy(m.data);
  } else if (m.type === 'settings') {
    useStore.setState({ settings: m.data });
  }
}

export function connect() {
  const url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
  ws = new WebSocket(url);
  ws.onopen = () => {
    useStore.setState({ connected: true });
    fetch('/api/settings').then((r) => r.json()).then((s) => useStore.setState({ settings: s })).catch(() => undefined);
    fetch('/api/heavy').then((r) => r.json()).then((h) => setHeavy(h)).catch(() => undefined);
  };
  ws.onmessage = (e) => { try { onMessage(JSON.parse(e.data)); } catch { /* mensagem inválida */ } };
  ws.onclose = () => {
    useStore.setState({ connected: false });
    setTimeout(connect, 1500);
  };
}

// ---------- unidades ----------
export function useUnits() {
  const u = useStore((s) => s.settings?.units);
  const speedMph = u?.speed === 'mph';
  const tempF = u?.temp === 'f';
  const bar = u?.pressure === 'bar';
  return {
    speedLabel: speedMph ? 'MPH' : 'KM/H',
    speed: (kmh: number) => Math.round(speedMph ? kmh * 0.621371 : kmh),
    temp: (c: number) => Math.round(tempF ? c * 1.8 + 32 : c),
    tempUnit: tempF ? '°F' : '°C',
    pressure: (psi: number) => (bar ? (psi * 0.0689476).toFixed(2) : psi.toFixed(1)),
    pressureUnit: bar ? 'bar' : 'psi',
    fuelLapsOnly: u?.fuel === 'laps',
  };
}

// Valor estável para seletores sem dados: um `[]` novo a cada leitura faz o React entrar em ciclo.
export const EMPTY: never[] = Object.freeze([]) as unknown as never[];
