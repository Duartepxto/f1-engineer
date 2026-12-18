import { join } from 'node:path';
import type { Review, ReviewLap, Trace } from '../../shared/types';
import { TelemetryState } from '../state/telemetry';
import { coverage, downsample } from '../state/trace';
import { decodePacket, PacketId, peekHeader } from '../udp/packets';
import { packets, type RecordingInfo } from './recording';

export async function review(dir: string, file: RecordingInfo, signal?: AbortSignal): Promise<Review> {
  const state = new TelemetryState();
  const standings: Review["standings"] = {};
  const laps = new Map<number, ReviewLap>();
  const collect = (tr: Trace, partial: boolean) => {
    const { lap, timeMs, valid, speed, gear, t, throttle, brake } = downsample(tr, 2)!;
    const tyre = state.status[state.playerIdx];
    laps.set(lap, {
      times: partial ? [] : state.splits.times,
      compound: tyre?.visualTyreCompound ?? 0,
      age: tyre?.tyresAgeLaps ?? 0,
      trace: { lap, timeMs, valid, speed, gear, t, throttle, brake },
      mini: partial ? state.miniState.slice() : state.lastMini.slice(),
      sectors: [], partial: partial || coverage(tr) < 0.85,
    });
  };
  state.hooks.onLapClosed = () => { if (state.current) {
    collect(state.current, false);
    standings[state.current.lap] = state.tower();
  } };
  for await (const buf of packets(join(dir, file.file), file.bytes, signal)) {
    const header = peekHeader(buf);
    if (header && state.session && header.sessionUID.toString() !== '0' && header.sessionUID.toString() !== state.sessionUID) break;
    const id = header?.packetId;
    if (id === undefined || ![PacketId.Session, PacketId.SessionHistory, PacketId.Event, PacketId.CarTelemetry,
      PacketId.LapData, PacketId.Motion, PacketId.Participants, PacketId.FinalClassification, PacketId.CarStatus].includes(id) || (id === PacketId.Motion && state.mapComplete)) continue;
    const result = decodePacket(buf);
    if (result.ok) state.ingest(result.packet);
  }
  if (state.current && coverage(state.current) > 0) collect(state.current, true);
  for (const row of state.lapRecords()) {
    const saved = laps.get(row.n);
    if (!saved) continue;
    saved.sectors = [row.s1, row.s2, row.s3];
    saved.trace.timeMs = row.timeMs;
    saved.trace.valid = row.valid;
  }
  return { field: state.tower(), standings, session: state.sessionInfo(), map: state.trackMap(), laps: [...laps.values()] };
}
