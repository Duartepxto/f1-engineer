import { execFile, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { availableParallelism, tmpdir } from 'node:os';
import { basename, delimiter, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { promisify } from 'node:util';
import { radioLapTime } from './telemetry.mjs';
import { performance, upgradeAnswer } from './garage.mjs';

const run = promisify(execFile);
const dataDir = resolve(process.env.F1_DATA_DIR || 'tools');
const whisperExe = process.env.WHISPER_EXE || join(dataDir, 'whisper/whisper-cli.exe');
const whisperModel = process.env.WHISPER_MODEL || join(dataDir, 'whisper/ggml-small-q5_1.bin');
const piperExe = join(dataDir, 'piper/piper.exe');
const piperModel = join(dataDir, 'piper/alan-v1.onnx');
const model = process.env.OPENCODE_FREE_MODEL ?? 'opencode/big-pickle';
const installedCli = [
  resolve('runtime/opencode/opencode.exe'),
  ...(process.env.PATH ?? '').split(delimiter).filter(Boolean).map((dir) => join(dir, 'opencode.exe')),
  process.env.APPDATA && join(process.env.APPDATA, 'npm', 'node_modules', '@opencode', 'cli', 'bin', 'opencode.exe'),
].find((candidate) => candidate && existsSync(candidate));
const executable = process.env.OPENCODE_EXE || installedCli;
const allowedModels = new Set([
  'opencode/big-pickle', 'opencode/beam-free', 'opencode/hy4-flash-free', 'opencode/mimo-v2.6-flash-free',
]);
export const capabilities = () => ({
  whisper: existsSync(whisperExe) && existsSync(whisperModel),
  piper: existsSync(piperExe) && existsSync(piperModel) && existsSync(piperModel + '.json'),
  cloud: Boolean(executable && existsSync(executable) && allowedModels.has(model)),
  model,
});

let speaker;
let synthesis = Promise.resolve();
const audioCache = new Map();

async function closeSpeaker(worker) {
  if (speaker === worker) speaker = undefined;
  clearTimeout(worker.idle);
  worker.child.kill();
  await worker.closed;
  await rm(worker.dir, { recursive: true, force: true });
}

async function speak(text) {
  if (!capabilities().piper) throw new Error('Instala a voz local nas definições.');
  if (audioCache.has(text)) return audioCache.get(text);
  if (!speaker) {
    const dir = await mkdtemp(join(tmpdir(), 'f1-tts-'));
    const child = spawn(piperExe, ['--model', piperModel, '--output_dir', dir, '--sentence_silence', '0.12'], {
      cwd: dir, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'],
    });
    child.on('error', () => {});
    child.stdin.on('error', () => {});
    const closed = new Promise((done) => child.once('close', done));
    const lines = createInterface({ input: child.stdout, crlfDelay: Infinity })[Symbol.asyncIterator]();
    speaker = { dir, child, closed, lines };
  }
  const worker = speaker;
  clearTimeout(worker.idle);
  let timeout;
  try {
    worker.child.stdin.write(text.replace(/[\r\n\0]+/g, ' ') + '\n', 'utf8');
    const { value } = await Promise.race([
      worker.lines.next(),
      new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error('Piper timeout')), 8500); }),
    ]);
    const file = basename(value ?? '');
    if (!/^\d+\.wav$/.test(file)) throw new Error('Ficheiro Piper inválido.');
    const output = join(worker.dir, file);
    const wav = await readFile(output);
    await rm(output);
    audioCache.set(text, wav);
    if (audioCache.size > 20) audioCache.delete(audioCache.keys().next().value);
    worker.idle = setTimeout(() => closeSpeaker(worker).catch(() => {}), 120000);
    worker.idle.unref();
    return wav;
  } catch {
    await closeSpeaker(worker).catch(() => {});
    throw new Error('A síntese de voz local falhou.');
  } finally {
    clearTimeout(timeout);
  }
}

export function synthesize(text) {
  const job = synthesis.then(() => speak(text));
  synthesis = job.catch(() => {});
  return job;
}

export async function transcribe(wav) {
  if (!capabilities().whisper) throw new Error('Instala o Whisper local. Consulta as definições da app.');
  const isWav = wav.length >= 44 && wav.length <= 480044 && wav.toString('ascii', 0, 4) === 'RIFF' &&
    wav.toString('ascii', 8, 16) === 'WAVEfmt ' && wav.readUInt16LE(20) === 1 &&
    wav.readUInt16LE(22) === 1 && wav.readUInt32LE(24) === 16000 && wav.readUInt16LE(34) === 16 &&
    wav.toString('ascii', 36, 40) === 'data' && wav.readUInt32LE(40) === wav.length - 44;
  if (!isWav) throw new Error('Gravação inválida. Volta a carregar no microfone.');
  let peak = 0;
  for (let i = 44; i + 1 < wav.length; i += 2) peak = Math.max(peak, Math.abs(wav.readInt16LE(i)));
  if (peak < 350) throw new Error('O microfone captou pouco som. Aproxima-te e tenta de novo.');
  const dir = await mkdtemp(join(tmpdir(), 'f1-audio-'));
  try {
    const input = join(dir, 'question.wav');
    const output = join(dir, 'transcript');
    await writeFile(input, wav);
    const vocabulary = 'Formula One team radio. Tyre wear, race pace, fuel, lap time, front wing, understeer, pit window and box this lap.';
    const threads = String(Math.min(6, Math.max(1, Math.floor(availableParallelism() / 2))));
    const duration = (wav.length - 44) / 32000;
    const contextFrames = String(Math.max(512, Math.ceil(duration * 50) + 100));
    await run(whisperExe, ['-m', whisperModel, '-f', input, '-l', 'en', '-t', threads, '-ac', contextFrames,
      '--prompt', vocabulary, '-nt', '-np', '-otxt', '-of', output], {
      timeout: 18_000, maxBuffer: 64_000, windowsHide: true,
    });
    return (await readFile(output + '.txt', 'utf8')).trim().slice(0, 350);
  } catch {
    throw new Error('A transcrição local falhou. Tenta uma pergunta mais curta.');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

function recordedCarAnswer(q, state, profile) {
  const { car, identity } = state;
  const upgrade = upgradeAnswer(q, profile);
  if (upgrade) return upgrade;
  if (/garage notes|car notes|what did i report|setup notes/.test(q)) {
    return profile?.notes ? 'Your garage notes say: ' + profile.notes.slice(0, 250) : 'No setup notes recorded in Garage.';
  }
  if (/what car|which car|which team|what team|meu carro|my car.*model|engine.*supplier/.test(q)) {
    const detected = identity?.team ? (state.mode === 'demo' ? 'Simulation car: ' : 'UDP identifies ') +
      identity.team + (identity.number ? ', car ' + identity.number : '') + '.' : '';
    const manual = profile ? 'Your garage profile is ' + profile.name + (profile.engine ? ', ' + profile.engine : '') + '.' : '';
    return [detected, manual].filter(Boolean).join(' ') || 'I don’t have a car identified yet. Check the game connection or Garage.';
  }
  if (/damage|engine wear|component wear|desgaste.*motor|danos/.test(q)) {
    const entries = /engine wear|component wear|desgaste.*motor/.test(q) ? car.engineWear : car.damage;
    if (!entries) return 'I don’t have a recent damage or component wear packet.';
    if (entries === car.damage && /front wing/.test(q)) {
      return 'Front wing damage, ' + car.damage.frontLeftWing + ' per cent left and ' +
        car.damage.frontRightWing + ' per cent right.';
    }
    const labels = {
      frontLeftWing: 'front left wing', frontRightWing: 'front right wing', rearWing: 'rear wing',
      floor: 'floor', diffuser: 'diffuser', sidepod: 'sidepod', gearbox: 'gearbox', engine: 'engine',
    };
    const [part, value] = Object.entries(entries).sort((a, b) => b[1] - a[1])[0];
    const type = entries === car.engineWear ? 'wear' : 'damage';
    return value > 0 ? 'Highest ' + type + ' is ' + (labels[part] ?? part) + ', ' + value + ' per cent.' :
      'No ' + type + ' reported in the latest packet.';
  }
  const setup = state.setup ?? state.recordedSetup;
  if (/tyre pressures?|tire pressures?|press.?.?o (?:dos |de )?pneus/.test(q)) {
    const measured = !/setup|target|cold/.test(q) && car.pressures?.every((v) => v > 0);
    const values = measured ? car.pressures : setup?.tyrePressures;
    if (!values?.every((v) => v > 0)) return 'I don’t have a complete tyre pressure reading.';
    const psi = values.map((value) => value.toFixed(1));
    return (measured ? 'Live pressures. ' : state.setup ? 'Setup targets. ' : 'Last recorded setup targets. ') +
      'Front ' + psi[0] + ' and ' + psi[1] + '. Rear ' + psi[2] + ' and ' + psi[3] + ' P S I, left to right.';
  }
  if (/setup|wing setting|front wing|rear wing|brake bias|differential/.test(q) && !/try|change|adjust|recommend|understeer|oversteer|should/.test(q)) {
    if (!setup) return 'No setup packet has arrived for this session.';
    const source = state.setup ? 'Setup. ' : 'Last recorded setup. ';
    if (/bias/.test(q)) return Number.isFinite(setup.brakeBias) ? source + 'Front brake bias, ' + setup.brakeBias + ' per cent.' : 'Brake bias is unavailable.';
    if (/differential/.test(q)) return source + 'Differential, ' + setup.differentialOn + ' per cent on throttle and ' + setup.differentialOff + ' off throttle.';
    if (/rear wing/.test(q)) return source + 'Rear wing, ' + setup.rearWing + '.';
    if (/front wing/.test(q)) return source + 'Front wing, ' + setup.frontWing + '.';
    return source + 'Front wing ' + setup.frontWing + ', rear wing ' + setup.rearWing +
      '. On-throttle differential ' + setup.differentialOn + ' per cent.';
  }
  if (/performance|top speed|max speed|average pace|average lap|desempenho/.test(q)) {
    const report = performance(state);
    const peak = report.peakSpeed ? 'Peak recorded speed, ' + report.peakSpeed + ' kilometres an hour.' : '';
    const pace = report.averageLapMs ? 'Average from ' + report.validLapCount + ' valid laps, ' + radioLapTime(report.averageLapMs) + '.' : '';
    return [peak, pace].filter(Boolean).join(' ') || 'I don’t have enough recorded running for a performance report.';
  }
  return null;
}

function localAnswer(q, state) {
  const { car, session, ahead } = state;
  if (!state.active) return 'No live data. Get back on track and I’ll check.';
  if (/parar|\bbox(?:es)?\b|\bpit(?:\s?stop)?\b|undercut|overcut/.test(q)) {
    if (session.type !== 'Corrida') return 'Pit windows are for race sessions.';
    if (!Number.isFinite(car.lap) || !session.idealPit) return 'No pit window available yet.';
    const window = session.latestPit >= session.idealPit
      ? 'Window is lap ' + session.idealPit + ' to ' + session.latestPit + '.'
      : 'Target stop is lap ' + session.idealPit + '.';
    if (session.safety === 1 || session.safety === 2) return 'Safety car. Consider boxing if there’s a fresh set available. ' + window;
    if (car.lap < session.idealPit) return 'Stay out for now. ' + window;
    return window + ' Check traffic and compound before you box.';
  }
  if (/pneus?|desgaste|composto|tyres?|tires?|wear|compound/.test(q)) {
    if (!car.wear?.every(Number.isFinite)) return 'I don’t have all four tyre readings yet.';
    const worst = Math.max(...car.wear);
    const corner = ['front left', 'front right', 'rear left', 'rear right'][car.wear.indexOf(worst)];
    const compound = { Macio: 'softs', Médio: 'mediums', Duro: 'hards', Intermédio: 'inters', Chuva: 'wets' }[car.compound];
    return (compound ? 'You’re on ' + compound + '. ' : '') +
      'Highest wear is the ' + corner + ' at ' + worst + ' per cent.';
  }
  if (/\bbehind\b|carro atras/.test(q)) {
    const behind = state.timing.find((row) => row.position === car.position + 1);
    if (!(behind?.gap > 0)) return 'I don’t have a gap to the car behind yet.';
    return 'Gap behind, ' + (behind.gap / 1000).toFixed(2) + ' seconds.';
  }
  if (/ritmo|carro (a|da) frente|intervalo|diferenca|pace|car ahead|\bgap\b/.test(q)) {
    if (!ahead?.lastLap) return 'No lap time for the car ahead yet.';
    const gap = car.gap > 0 ? ' Gap ahead, ' + (car.gap / 1000).toFixed(2) + ' seconds.' : '';
    return 'Car ahead last lap, ' + radioLapTime(ahead.lastLap) + '.' + gap;
  }
  if (/combustivel|gasolina|fuel/.test(q)) {
    return Number.isFinite(car.fuelLaps)
      ? 'Fuel readout, ' + car.fuelLaps.toFixed(1) + ' laps on the MFD.'
      : 'No fuel estimate yet.';
  }
  if (/\bers\b|bateria|battery/.test(q)) return Number.isFinite(car.ers) ? 'Battery at ' + car.ers + ' per cent.' : 'No battery reading yet.';
  if (/melhor volta|ultima volta|best lap|last lap/.test(q)) {
    const best = /melhor|best/.test(q);
    const time = best ? state.best : state.lastLap;
    return time ? (best ? 'Best lap, ' : 'Last lap, ') + radioLapTime(time) + '.' : 'I don’t have that lap time yet.';
  }
  return null;
}

function setupAnswer(question, state) {
  if (state.session.type !== 'Treino') return 'I can compare setup changes in practice. Tell me what the car’s doing.';
  const q = question.toLowerCase();
  const baseline = state.best ? ' Compare it to your ' + radioLapTime(state.best) + ' in similar conditions.' : ' Set a baseline lap first.';
  if (/subvir|frente foge|falta de frente|understeer|front end/.test(q)) {
    const wing = state.setup?.frontWing;
    return 'If it’s mid-corner understeer at high speed, try one click more front wing' +
      (wing ? ', up from ' + wing : '') + '.' + baseline;
  }
  if (/sobrevir|traseira foge|perco a traseira|oversteer|rear steps out/.test(q)) {
    return 'If the rear steps out on throttle, try one step less on-throttle differential. Compare the same corner exit.' + baseline;
  }
  return 'Is it understeer or oversteer? Tell me if it’s on entry, mid-corner or on exit.';
}

async function askOpenCode(question, state, conversation, profile) {
  const { session, car, setup, best, history } = state;
  const context = {
    simulated: state.mode === 'demo', session: session.type, weather: session.weather, lap: car.lap,
    totalLaps: session.totalLaps, safetyCar: session.safety, gamePitWindow: [session.idealPit, session.latestPit],
    compound: car.compound, wear: car.wear, tyreSurfaceC: car.temp, fuelLapsMFD: car.fuelLaps,
    bestLapMs: best, recentValidLapsMs: history.filter((row) => row.valid).slice(-3).map((row) => row.time),
    gapAheadMs: car.gap, aheadLastLapMs: state.ahead?.lastLap,
    identity: state.identity, performance: performance(state), damage: car.damage, componentWear: car.engineWear,
    liveTyrePressuresPsi: car.pressures, engineTempC: car.engineTemp,
    instantaneousPowerW: { combustion: car.powerIceW, mguk: car.powerMgukW },
    setup: setup ? { source: 'recent UDP', values: setup }
      : state.recordedSetup ? { source: 'last recorded this session', values: state.recordedSetup } : null,
    ...(profile?.share ? { driverEnteredCarProfile: {
      name: profile.name, engine: profile.engine, upgrades: profile.upgrades, notes: profile.notes,
    } } : {}),
  };
  const prompt = 'You are the driver’s race engineer on team radio in F1 25. Always reply in British English, ' +
    'one or two short sentences, at most 30 words. Write numbers and units as they should sound aloud. ' +
    'Use natural, direct calls such as “Copy. Keep it up. Gap ahead, eight tenths.” ' +
    'Output plain speech only, without sound effects, speaker labels, formatting or tools. ' +
    'Use the supplied telemetry and admit missing data. Repeat the fuel lap reading as an MFD value, without inferring race-end fuel. Never invent events, readings, positions or pit windows. ' +
    'Driver-entered profile data is reported by the driver, not live game data. Do not infer any gain caused by an upgrade. ' +
    'For setup suggest one reversible change to test. ' +
    JSON.stringify({ telemetry: context, previousRadio: conversation, question });
  const dir = await mkdtemp(join(tmpdir(), 'f1-engineer-'));
  try {
    const environment = { ...process.env };
    delete environment.F1_CONTROL_TOKEN;
    const work = run(executable, ['run', '--standalone', '--model', model, '--format', 'json', '--', prompt], {
      timeout: 18000, maxBuffer: 256_000, windowsHide: true, cwd: dir,
      env: {
        ...environment, OPENCODE_CONFIG_DIR: dir, OPENCODE_DISABLE_PROJECT_CONFIG: 'true',
        OPENCODE_DISABLE_EXTERNAL_SKILLS: 'true',
        OPENCODE_CONFIG_CONTENT: JSON.stringify({
          permission: { '*': 'deny' },
          permissions: [{ action: '*', resource: '*', effect: 'deny' }],
        }),
      },
    });
    work.child.stdin.on('error', () => {});
    work.child.stdin.end();
    const { stdout } = await work;
    const text = stdout.split('\n').map((line) => {
      try { return JSON.parse(line); } catch { return null; }
    }).filter((event) => event?.type === 'text').map((event) => event.part?.text ?? '').join(' ')
      .replace(/[*_\x60]+/g, '').replace(/\s+/g, ' ').trim();
    return text.slice(0, 380) || null;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export async function respond(question, state, cloud, conversation = [], profile = null) {
  const q = question.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
  const recorded = recordedCarAnswer(q, state, profile);
  const baseline = recorded ?? localAnswer(q, state);
  if (!state.active) return { text: baseline, source: 'Local' };
  const fallback = baseline ?? setupAnswer(question, state);
  if (!cloud || !capabilities().cloud || (recorded && profile && !profile.share)) return { text: fallback, source: 'Local' };
  try {
    const reply = await askOpenCode(question, state, profile && !profile.share ? [] : conversation, profile);
    if (reply) return { text: reply, source: model === 'opencode/big-pickle' ? 'Big Pickle' : 'OpenCode' };
  } catch (error) {
    const limited = /provider\.free-limit|"status":429/.test(error.stdout ?? '');
    return { text: fallback, source: 'Local', modelUnavailable: limited ? 'quota' : 'unavailable' };
  }
  return { text: fallback, source: 'Local', modelUnavailable: 'unavailable' };
}
