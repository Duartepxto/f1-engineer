import assert from 'node:assert/strict';
import test from 'node:test';
import { decode, Telemetry } from '../server/telemetry.mjs';
import { demoSnapshot, chooseScenario } from '../server/demo.mjs';
import { respond } from '../server/engineer.mjs';

function packet(id, length, { frame = 100, player = 3, uid = 17n } = {}) {
  const data = Buffer.alloc(length);
  data.writeUInt16LE(2025);
  data[2] = 25;
  data[5] = 1;
  data[6] = id;
  data.writeBigUInt64LE(uid, 7);
  data.writeUInt32LE(frame, 23);
  data[27] = player;
  return data;
}

test('decodes the player selected by the packet header and orders tyre readings by corner', () => {
  const data = packet(6, 1352);
  const car = 29 + 3 * 60;
  data.writeUInt16LE(308, car);
  data.writeFloatLE(0.97, car + 2);
  data.writeFloatLE(0.08, car + 10);
  data[car + 15] = 7;
  data[car + 18] = 1;
  data.set([95, 94, 92, 91], car + 30);
  assert.deepEqual(decode(data).value, {
    speed: 308, throttle: 97, brake: 8, gear: 7, rpm: 0, drs: true, temp: [92, 91, 95, 94],
  });
  assert.equal(decode(data.subarray(0, -1)), null);
  data.writeUInt16LE(2026);
  assert.equal(decode(data), null);
});

test('keeps session end and rejects packets from before a flashback or from a replaced session', () => {
  const game = new Telemetry();
  const session = packet(1, 753);
  session[35] = 15;
  session[36] = 7;
  session[682] = 15;
  session[683] = 18;
  game.ingest(decode(session));
  game.ingest(decode(packet(6, 1352)));
  assert.equal(game.snapshot().active, true);
  assert.equal(game.snapshot().session.track, 'Silverstone');
  assert.equal(game.snapshot().session.idealPit, 15);
  const end = packet(3, 45, { frame: 102 });
  end.write('SEND', 29);
  game.ingest(decode(end));
  game.ingest(decode(session));
  assert.equal(game.snapshot().active, false);
  const flashback = packet(3, 45, { frame: 104 });
  flashback.write('FLBK', 29);
  game.ingest(decode(flashback));
  game.ingest(decode(session));
  assert.deepEqual(game.snapshot().session, {});
  game.ingest(decode(packet(1, 753, { uid: 18n })));
  game.ingest(decode(session));
  assert.equal(game.uid, '18');
});

test('only alerts on penalties for the local player and deduplicates Safety Car sources', () => {
  const game = new Telemetry();
  const penalty = packet(3, 45);
  penalty.write('PENA', 29);
  penalty[35] = 1;
  penalty[37] = 5;
  game.ingest(decode(penalty));
  assert.equal(game.snapshot().alerts.length, 0);
  penalty[35] = 3;
  game.ingest(decode(penalty));
  const safety = packet(3, 45);
  safety.write('SCAR', 29);
  safety[33] = 1;
  game.ingest(decode(safety));
  const session = packet(1, 753);
  session[35] = 15;
  session[153] = 1;
  game.ingest(decode(session));
  assert.deepEqual(game.snapshot().alerts.map(({ text, priority }) => [text, priority]), [
    ['Safety Car em pista.', 3], ['Penalização de 5 segundos.', 3],
  ]);
});

test('answers tyre and pit questions locally, guards inactive sessions and proposes a practice setup test', async () => {
  chooseScenario('Corrida');
  const state = demoSnapshot();
  assert.match((await respond('Como estão os pneus?', state, false)).text, /28 por cento/);
  assert.match((await respond('Vale a pena parar agora?', state, false)).text, /volta 15 à 18/);
  assert.match((await respond('E os pneus?', { ...state, active: false }, false)).text, /Sem telemetria ativa/);
  chooseScenario('Treino');
  assert.match((await respond('O carro subvira a meio da curva.', demoSnapshot(), false)).text, /asa dianteira.*1:30.742/);
});
