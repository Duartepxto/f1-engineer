// Ponta a ponta: o simulador emite bytes UDP reais, o descodificador lê-os e o estado
// produz voltas, referência, mapa e classificação coerentes.
import { describe, it, expect } from 'vitest';
import { Simulator } from '../src/server/sources/simulator';
import { PacketId, type Packet, decodePacket } from '../src/server/udp/packets';
import { TelemetryState } from '../src/server/state/telemetry';
import { RuleEngineer } from '../src/server/engineer/rules';
import { defaultSettings } from '../src/server/settings';

describe('simulador → descodificador → estado', () => {
  const state = new TelemetryState();
  const sim = new Simulator();
  let packets = 0, bad = 0;
  sim.start((b) => { packets++; const r = decodePacket(b); if (!r.ok) bad++; else state.ingest(r.packet); }, { kind: 'corrida' });
  sim.stop();
  const snap = state.snapshot({ source: 'sim', receiving: true, hz: 30, lastPacketAgoMs: 0, wrongFormat: null, port: 20777, recording: null });
  const heavy = state.heavy();

  it('todos os pacotes são válidos', () => {
    expect(packets).toBeGreaterThan(10000);
    expect(bad).toBe(0);
  });
  it('fecha voltas com tempos realistas', () => {
    expect(snap.laps.length).toBeGreaterThanOrEqual(4);
    for (const l of snap.laps) {
      expect(l.timeMs).toBeGreaterThan(95_000);
      expect(l.timeMs).toBeLessThan(115_000);
      expect(l.s1 + l.s2 + l.s3).toBeCloseTo(l.timeMs, -2);
    }
  });
  it('tem referência, mapa completo e curvas', () => {
    expect(heavy.reference?.lap).toBe(snap.lap?.bestLapNum);
    expect(heavy.map?.complete).toBe(true);
    expect(heavy.corners.length).toBeGreaterThanOrEqual(6);
  });
  it('fecha os 24 minissetores e compara os tempos observados', () => {
    expect(state.lastMini).toHaveLength(24);
    expect(state.lastMini.every(m => m === 'green' || m === 'yellow' || m === 'purple')).toBe(true);
    expect(state.splits.personal.every(t => Number.isFinite(t) && t > 0)).toBe(true);
  });
  it('reinicia o delta de stint quando muda o jogo de pneus', () => {
    const copy = Object.assign(new TelemetryState(), state);
    copy.settings = { ...state.settings, deltaRef: 'stint' };
    expect(copy.reference()?.timeMs).toBeGreaterThan(0);
    const packet = {
      id: PacketId.CarStatus,
      header: { sessionUID: BigInt(copy.sessionUID ?? '0'), playerCarIndex: copy.playerIdx, sessionTime: copy.sessionTime },
      carStatusData: copy.status.map(car => ({ ...car, tyresAgeLaps: 0 })),
    } as Packet;
    copy.ingest(packet);
    expect(copy.reference()).toBeNull();
    copy.settings.deltaRef = 'session';
    expect(copy.reference()?.timeMs).toBeGreaterThan(0);
  });
  it('apresenta o aviso de cinco segundos por cortar a curva', () => {
    const preview = new TelemetryState();
    preview.previewPenalty();
    expect(preview.snapshot(snap.link).steward).toMatchObject({
      decision: '+5 s', reason: 'Ganho de tempo ao cortar a curva',
    });
  });
  it('classificação com 20 carros e o jogador marcado', () => {
    expect(snap.tower).toHaveLength(20);
    expect(snap.tower.filter((r) => r.isPlayer)).toHaveLength(1);
    expect(snap.tower.map((r) => r.pos)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
  });
  it('o engenheiro local responde com dados da telemetria', () => {
    const eng = new RuleEngineer(() => defaultSettings());
    const a = eng.answer('como estão os pneus?', state);
    expect(a).toMatch(/%|°/);
  });
});
