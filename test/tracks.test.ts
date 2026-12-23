import { describe, it, expect } from 'vitest';
import { TRACKS } from '../src/shared/f1';
import { miniBounds } from '../src/shared/minis';
import { alignTrack, storedTrack, type Points } from '../src/server/tracks';
import { TelemetryState } from '../src/server/state/telemetry';
import { PacketId, type Packet } from '../src/server/udp/packets';

describe('pistas guardadas', () => {
  it.each(Object.entries(TRACKS))('%s tem traçado fechado e curvas por ordem', (id, info) => {
    const t = storedTrack(+id)!;
    expect(t, info.name).toBeTruthy();
    expect(t.points.length).toBeGreaterThan(300);
    const gaps = t.points.map((p, i) => { const q = t.points[(i + 1) % t.points.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]); });
    expect(Math.max(...gaps)).toBeLessThan(15);
    const f = t.corners.map((c) => c.f);
    expect(f).toEqual([...f].sort((a, b) => a - b));
    if (+id < 39) { expect(f.length).toBeGreaterThanOrEqual(10); expect(t.sectors![0]).toBeLessThan(t.sectors![1]); }
  });

  it('os minissetores respeitam as linhas de setor', () => {
    const b = miniBounds(7004, 2253, 5048);
    expect(b).toHaveLength(25);
    expect(b).toContain(2253);
    expect(b).toContain(5048);
    expect(b).toEqual([...b].sort((x, y) => x - y));
    expect(miniBounds(4800, 0, 0)[12]).toBe(2400);
  });

  it('encaixa um traçado do jogo rodado, espelhado e deslocado', () => {
    const base = storedTrack(10)!.points;
    const game: Points = base.map(([x, y]) => [-(x * Math.cos(1) - y * Math.sin(1)) + 900, x * Math.sin(1) + y * Math.cos(1) - 300]);
    const fit = alignTrack(game, base);
    expect(fit.rms).toBeLessThan(1);
    expect(fit.points[100][0]).toBeCloseTo(base[100][0], 0);
  });

  it('mostra o mapa logo no primeiro pacote de sessão', () => {
    const state = new TelemetryState();
    state.ingest({ id: PacketId.Session, header: { sessionUID: 5n, playerCarIndex: 0, sessionTime: 0 }, session: { trackId: 11, trackLength: 5793, sector2LapDistanceStart: 0, sector3LapDistanceStart: 0 } } as unknown as Packet);
    expect(state.trackMap()).toMatchObject({ trackId: 11, complete: true });
    expect(state.trackMap()!.corners).toHaveLength(11);
    expect(state.sectorStarts()[0]).toBeGreaterThan(1500);
  });
});
