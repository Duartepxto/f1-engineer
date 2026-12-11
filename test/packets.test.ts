import { describe, it, expect } from 'vitest';
import { sizeOf } from '../src/server/udp/codec';
import { Bodies, HEADER_SIZE, PACKET_SIZES, PacketId, decodePacket, encodePacket } from '../src/server/udp/packets';

describe('esquemas UDP 2025', () => {
  it('o cabeçalho tem 29 bytes', () => expect(HEADER_SIZE).toBe(29));

  for (const [id, size] of Object.entries(PACKET_SIZES)) {
    const body = Bodies[Number(id) as PacketId];
    if (!body) continue;
    it(`pacote ${id} tem ${size} bytes`, () => expect(HEADER_SIZE + sizeOf(body)).toBe(size));
  }

  it('codifica e descodifica telemetria do carro', () => {
    const cars = Array.from({ length: 22 }, (_, i) => ({ speed: 200 + i, throttle: 0.5, gear: 7, engineRPM: 11000, brakesTemperature: [500, 510, 600, 610], tyresSurfaceTemperature: [90, 91, 95, 96], tyresPressure: [21.5, 21.6, 23.1, 23.2] }));
    const buf = encodePacket(PacketId.CarTelemetry, { playerCarIndex: 3, frameIdentifier: 42 }, { carTelemetryData: cars, suggestedGear: 8 });
    expect(buf.length).toBe(PACKET_SIZES[6]);
    const r = decodePacket(buf);
    expect(r.ok).toBe(true);
    if (!r.ok || r.packet.id !== PacketId.CarTelemetry) throw new Error('falhou');
    expect(r.packet.header.playerCarIndex).toBe(3);
    expect(r.packet.header.frameIdentifier).toBe(42);
    expect(r.packet.carTelemetryData[5].speed).toBe(205);
    expect(r.packet.carTelemetryData[0].brakesTemperature).toEqual([500, 510, 600, 610]);
    expect(r.packet.carTelemetryData[0].tyresPressure[2]).toBeCloseTo(23.1, 4);
    expect(r.packet.suggestedGear).toBe(8);
  });

  it('descodifica eventos com detalhes', () => {
    const d = Buffer.alloc(12); d[0] = 4; d.writeFloatLE(92.345, 1);
    const r = decodePacket(encodePacket(PacketId.Event, {}, { code: 'FTLP', details: d }));
    if (!r.ok || r.packet.id !== PacketId.Event) throw new Error('falhou');
    expect(r.packet.event.code).toBe('FTLP');
    expect((r.packet.event as any).vehicleIdx).toBe(4);
    expect((r.packet.event as any).lapTime).toBeCloseTo(92.345, 3);
  });

  it('rejeita outros formatos e pacotes curtos', () => {
    const b = encodePacket(PacketId.Session, {}, {});
    b.writeUInt16LE(2024, 0);
    expect(decodePacket(b)).toMatchObject({ ok: false, reason: 'format', format: 2024 });
    expect(decodePacket(Buffer.alloc(10))).toMatchObject({ ok: false, reason: 'short' });
    const ok = encodePacket(PacketId.LapData, {}, {});
    expect(decodePacket(ok.subarray(0, 100))).toMatchObject({ ok: false, reason: 'size' });
  });

  it('lê o nome do participante até ao primeiro zero', () => {
    const parts = [{ name: 'Lando Norris', teamId: 8, raceNumber: 4 }];
    const r = decodePacket(encodePacket(PacketId.Participants, {}, { numActiveCars: 20, participants: parts }));
    if (!r.ok || r.packet.id !== PacketId.Participants) throw new Error('falhou');
    expect(r.packet.participants[0].name).toBe('Lando Norris');
    expect(r.packet.numActiveCars).toBe(20);
  });
});
