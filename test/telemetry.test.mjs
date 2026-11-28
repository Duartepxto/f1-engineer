import assert from 'node:assert/strict';
import test from 'node:test';
import { decode, Telemetry } from '../server/telemetry.mjs';
import { demoSnapshot, chooseScenario } from '../server/demo.mjs';
import { respond } from '../server/engineer.mjs';
import { cleanProfile } from '../server/garage.mjs';
import { sampleAt, sectors } from '../public/charts.js';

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
    innerTemp: [0, 0, 0, 0], engineTemp: 0, pressures: [0, 0, 0, 0],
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
    ['Safety car deployed.', 3], ['Time penalty, 5 seconds.', 3],
  ]);
});

test('answers tyre and pit questions locally, guards inactive sessions and proposes a practice setup test', async () => {
  chooseScenario('Corrida');
  const state = demoSnapshot();
  assert.match((await respond('How are the tyres?', state, false)).text, /28 per cent/);
  assert.match((await respond('Should we box now?', state, false)).text, /lap 15 to 18/);
  assert.match((await respond('How are the tyres?', { ...state, active: false }, false)).text, /No live data/);
  chooseScenario('Treino');
  assert.match((await respond('I have mid-corner understeer.', demoSnapshot(), false)).text, /front wing.*1 minute 30 point 7 4 2/);
});

test('aligns current and reference laps at the same physical distance', () => {
  const state = demoSnapshot();
  assert.equal(sectors(state).length, 4);
  assert.equal(sampleAt(state.trace, 1, 'elapsed'), 91284);
  assert.equal(sampleAt(state.bestTrace, 1, 'elapsed'), 90742);
  const trace = [{ x: 0.2, elapsed: 15000, gear: 5 }, { x: 0.204, elapsed: 15300, gear: 7 }];
  assert.ok(Math.abs(sampleAt(trace, 0.202, 'elapsed') - 15150) < 0.001);
  assert.equal(sampleAt(trace, 0.202, 'gear'), 5);
  assert.equal(sampleAt(trace, 0.7, 'elapsed'), null);
  assert.equal(sampleAt([{ x: 0.2, elapsed: 15000 }, { x: 0.205, elapsed: 16000 }], 0.202, 'elapsed'), null);
});

test('reads official sector distances and correlates position and elapsed time with lap telemetry', () => {
  const game = new Telemetry();
  const session = packet(1, 753);
  session[35] = 15;
  session.writeUInt16LE(5000, 33);
  session.writeFloatLE(1500, 745);
  session.writeFloatLE(3400, 749);
  game.ingest(decode(session));
  const lap = packet(2, 1285);
  const slot = 29 + 3 * 57;
  lap.writeUInt32LE(24000, slot + 4);
  lap.writeFloatLE(1250, slot + 20);
  lap[slot + 33] = 4;
  game.ingest(decode(lap));
  const telemetry = packet(6, 1352);
  telemetry[29 + 3 * 60 + 15] = 6;
  game.ingest(decode(telemetry));
  const motion = packet(0, 1349);
  motion.writeFloatLE(19, 29 + 3 * 60);
  motion.writeFloatLE(31, 29 + 3 * 60 + 8);
  game.ingest(decode(motion));
  const state = game.snapshot();
  assert.deepEqual(sectors(state), [0, 0.3, 0.68, 1]);
  assert.deepEqual(state.map, [[19, 31, 0.25, 100]]);
  assert.equal(state.trace[0].elapsed, 24000);
  assert.equal(state.trace[0].gear, 6);
});

test('does not combine mismatched frames and expires only the silent streams', () => {
  const game = new Telemetry();
  const session = packet(1, 753);
  session[35] = 15;
  session.writeUInt16LE(5000, 33);
  game.ingest(decode(session));
  const inputs = packet(6, 1352, { frame: 101 });
  inputs.writeUInt16LE(280, 29 + 3 * 60);
  game.ingest(decode(inputs));
  const lap = packet(2, 1285, { frame: 100 });
  const position = 29 + 3 * 57;
  lap.writeFloatLE(1250, position + 20);
  lap.writeUInt32LE(21000, position + 4);
  lap[position + 33] = 2;
  game.ingest(decode(lap));
  assert.equal(game.snapshot().trace.length, 0);
  lap.writeUInt32LE(101, 23);
  game.ingest(decode(lap));
  assert.equal(game.snapshot().trace[0].speed, 280);
  const later = game.lastAt + 1100;
  game.received.set(2, later - 20);
  const state = game.snapshot(later);
  assert.equal(state.active, true);
  assert.equal(state.quality.inputs, false);
  assert.equal(state.car.speed, undefined);
  assert.equal(state.car.lap, 2);
});

test('uses the player team or custom livery from the participants packet', () => {
  const game = new Telemetry();
  const participants = packet(4, 1284);
  const slot = 30 + 3 * 57;
  participants[29] = 4;
  participants[slot + 3] = 8;
  game.ingest(decode(participants));
  assert.deepEqual(game.snapshot().teamTheme, { name: 'McLaren', color: '#ff9f42' });
  participants[slot + 3] = 104;
  participants[slot + 44] = 2;
  participants.set([2, 4, 8, 56, 174, 90], slot + 45);
  game.ingest(decode(participants));
  assert.deepEqual(game.snapshot().teamTheme, { name: 'My Team', color: '#38ae5a' });
  game.ingest(decode(packet(1, 753, { uid: 18n })));
  assert.equal(game.snapshot().teamTheme, undefined);
});

test('decodes the full player setup and keeps a blank packet separate from the last known setup', async () => {
  const game = new Telemetry();
  const data = packet(5, 1133);
  const car = 29 + 3 * 50;
  data.set([27, 24, 65, 50], car);
  data.writeFloatLE(-3.25, car + 4);
  data[car + 27] = 55;
  data[car + 28] = 60;
  data.writeFloatLE(22, car + 29);
  data.writeFloatLE(22.5, car + 33);
  data.writeFloatLE(24, car + 37);
  data.writeFloatLE(24.5, car + 41);
  game.ingest(decode(data));
  const { setup } = game.snapshot();
  assert.equal(setup.frontCamber, -3.25);
  assert.equal(setup.engineBraking, 60);
  assert.deepEqual(setup.tyrePressures, [24, 24.5, 22, 22.5]);
  game.ingest(decode(packet(5, 1133, { frame: 101 })));
  assert.equal(game.snapshot().setup, null);
  assert.equal(game.snapshot().recordedSetup.brakeBias, 55);
  assert.match((await respond('What is my brake bias?', game.snapshot(), false)).text, /Last recorded setup.*55 per cent/);
});

test('the engineer reads recorded upgrades from the matching garage profile, including offline', async () => {
  const input = { name: 'Career S2', upgrades: { aero: 'Front wing upgrade' }, binding: { teamId: 8, number: 4 } };
  assert.equal(cleanProfile(input, { teamId: 1, number: 4 }), null);
  const profile = cleanProfile(input, { teamId: 8, number: 4 });
  assert.equal(profile.share, false);
  const state = { ...demoSnapshot(), active: false };
  assert.match((await respond('Which aero upgrades do I have?', state, false, [], profile)).text, /Front wing upgrade/);
  assert.match((await respond('Which aero upgrades do I have?', state, false)).text, /don’t have any confirmed upgrades/);
});
