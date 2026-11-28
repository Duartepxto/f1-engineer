import { execFile, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { availableParallelism, tmpdir } from 'node:os';
import { basename, delimiter, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { promisify } from 'node:util';
import { lapTime } from './telemetry.mjs';

const run = promisify(execFile);
const whisperExe = process.env.WHISPER_EXE || resolve('tools/whisper/whisper-cli.exe');
const whisperModel = process.env.WHISPER_MODEL || resolve('tools/whisper/ggml-small-q5_1.bin');
const piperExe = resolve('tools/piper/piper.exe');
const piperModel = resolve('tools/piper/tugao-v1.onnx');
const model = process.env.OPENCODE_FREE_MODEL ?? 'opencode/big-pickle';
const installedCli = [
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
    const vocabulary = 'Perguntas de um piloto de corrida sobre pneus, desgaste, combustível, ritmo, voltas, asa e paragem nas boxes.';
    const threads = String(Math.min(6, Math.max(1, Math.floor(availableParallelism() / 2))));
    const duration = (wav.length - 44) / 32000;
    const contextFrames = String(Math.max(512, Math.ceil(duration * 50) + 100));
    await run(whisperExe, ['-m', whisperModel, '-f', input, '-l', 'pt', '-t', threads, '-ac', contextFrames,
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

function localAnswer(question, state) {
  const q = question.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
  const { car, session, ahead } = state;
  if (!state.active) return 'Sem telemetria ativa. Volta à pista para eu confirmar os dados.';
  if (/parar|boxes|pit stop|pitstop|undercut|overcut/.test(q)) {
    if (session.type !== 'Corrida') return 'A janela de paragem só se aplica em corrida.';
    if (!Number.isFinite(car.lap) || !session.idealPit) return 'Ainda não tenho uma janela de paragem do jogo.';
    const window = 'A janela indicada pelo jogo é da volta ' + session.idealPit + ' à ' + session.latestPit + '.';
    if (session.safety === 1 || session.safety === 2) return 'Safety Car ativo. Considera parar se tiveres pneus disponíveis. ' + window;
    if (car.lap < session.idealPit) return 'Ainda estamos antes da janela de paragem. ' + window;
    return window + ' Confirma o tráfego e o composto antes de entrar.';
  }
  if (/pneus?|desgaste|composto/.test(q)) {
    if (!car.wear?.every(Number.isFinite)) return 'Ainda não tenho os quatro valores de desgaste dos pneus.';
    const worst = Math.max(...car.wear);
    const corner = ['frente esquerda', 'frente direita', 'traseira esquerda', 'traseira direita'][car.wear.indexOf(worst)];
    return (car.compound ? 'Composto ' + car.compound.toLowerCase() + '. ' : '') +
      'O mais gasto é o pneu da ' + corner + ', com ' + worst + ' por cento de desgaste.';
  }
  if (/ritmo|carro (a|da) frente|intervalo|diferenca/.test(q)) {
    if (!ahead?.lastLap) return 'Ainda não tenho um tempo de volta válido para o carro à frente.';
    const gap = car.gap > 0 ? ' Está a ' + (car.gap / 1000).toFixed(2).replace('.', ',') + ' segundos.' : '';
    return 'O carro à frente fez a última volta em ' + lapTime(ahead.lastLap) + '.' + gap;
  }
  if (/combustivel|gasolina/.test(q)) {
    return Number.isFinite(car.fuelLaps)
      ? 'A estimativa de combustível é de ' + car.fuelLaps.toFixed(1).replace('.', ',') + ' voltas.'
      : 'Ainda não recebi a estimativa de combustível.';
  }
  if (/\bers\b|bateria/.test(q)) return Number.isFinite(car.ers) ? 'Bateria a ' + car.ers + ' por cento.' : 'Ainda não recebi a carga do ERS.';
  if (/melhor volta|ultima volta/.test(q)) {
    const best = q.includes('melhor');
    const time = best ? state.best : state.lastLap;
    return time ? (best ? 'Melhor volta: ' : 'Última volta: ') + lapTime(time) + '.' : 'Ainda não tenho esse tempo de volta.';
  }
  return null;
}

function setupAnswer(question, state) {
  if (state.session.type !== 'Treino') return 'Nos treinos consigo comparar alterações de setup. Diz-me em que fase da curva sentes o problema.';
  const q = question.toLowerCase();
  const baseline = state.best ? ' Usa ' + lapTime(state.best) + ' como referência, em condições semelhantes.' : ' Regista uma volta de referência primeiro.';
  if (/subvir|frente foge|falta de frente/.test(q)) {
    const wing = state.setup?.frontWing;
    return 'Se a frente foge a meio de curvas rápidas, testa mais um ponto de asa dianteira' +
      (wing ? ', atualmente em ' + wing : '') + '.' + baseline;
  }
  if (/sobrevir|traseira foge|perco a traseira/.test(q)) {
    return 'Se a traseira foge ao acelerar, testa baixar um passo no diferencial em aceleração e compara a saída da mesma curva.' + baseline;
  }
  return 'Diz-me se o carro sai de frente ou de traseira e se acontece na entrada, a meio ou na saída da curva.';
}

async function askOpenCode(question, state, conversation) {
  const { session, car, setup, best, history } = state;
  const context = {
    simulated: state.mode === 'demo', session: session.type, weather: session.weather, lap: car.lap,
    totalLaps: session.totalLaps, safetyCar: session.safety, gamePitWindow: [session.idealPit, session.latestPit],
    compound: car.compound, wear: car.wear, temperature: car.temp, fuelLaps: car.fuelLaps,
    bestLapMs: best, recentValidLapsMs: history.filter((row) => row.valid).slice(-3).map((row) => row.time),
    gapAheadMs: car.gap, aheadLastLapMs: state.ahead?.lastLap, setup,
  };
  const prompt = 'És o engenheiro do piloto, a falar num rádio de equipa durante uma sessão de F1 25. Responde em português de Portugal, ' +
    'uma ou duas frases curtas, até 30 palavras. Lê decimais e unidades da forma como soam em voz alta. ' +
    'Usa frases diretas e naturais, por exemplo «Entendido. Mantém o ritmo. O carro à frente está a oito décimas.» ' +
    'Não coloques efeitos sonoros, nomes de locutores, marcações, formatação ou ferramentas na resposta. ' +
    'Usa os dados atuais, indicando quando faltam. Não inventes eventos, números, posição ou janela de paragem. ' +
    'Para setup propõe uma alteração reversível a testar. ' +
    JSON.stringify({ telemetry: context, previousRadio: conversation, question });
  const dir = await mkdtemp(join(tmpdir(), 'f1-engineer-'));
  try {
    const work = run(executable, ['run', '--standalone', '--model', model, '--format', 'json', '--', prompt], {
      timeout: 18000, maxBuffer: 256_000, windowsHide: true, cwd: dir,
      env: {
        ...process.env, OPENCODE_CONFIG_DIR: dir, OPENCODE_DISABLE_PROJECT_CONFIG: 'true',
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

export async function respond(question, state, cloud, conversation = []) {
  const baseline = localAnswer(question, state);
  if (!state.active) return { text: baseline, source: 'Local' };
  const fallback = baseline ?? setupAnswer(question, state);
  if (!cloud || !capabilities().cloud) return { text: fallback, source: 'Local' };
  try {
    const reply = await askOpenCode(question, state, conversation);
    if (reply) return { text: reply, source: model === 'opencode/big-pickle' ? 'Big Pickle' : 'OpenCode' };
  } catch (error) {
    const limited = /provider\.free-limit|"status":429/.test(error.stdout ?? '');
    return { text: fallback, source: 'Local', modelUnavailable: limited ? 'quota' : 'unavailable' };
  }
  return { text: fallback, source: 'Local', modelUnavailable: 'unavailable' };
}
