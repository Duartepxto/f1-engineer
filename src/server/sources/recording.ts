// Gravação e reprodução dos datagramas UDP tal como chegaram.
// Formato .f1rec: cabeçalho "F1REC1\n" e depois registos [u32 ms desde o início][u16 tamanho][bytes].
import { createWriteStream, type WriteStream, readFileSync, readdirSync, statSync, mkdirSync, unlinkSync } from 'node:fs';
import { join, basename } from 'node:path';

const MAGIC = Buffer.from('F1REC1\n');

export class Recorder {
  private out: WriteStream | null = null;
  private t0 = 0;
  file: string | null = null;

  constructor(private dir: string) {}

  start(name: string): void {
    this.stop();
    mkdirSync(this.dir, { recursive: true });
    const safe = name.replace(/[^\w\-. ]+/g, '_');
    this.file = join(this.dir, `${safe}.f1rec`);
    this.out = createWriteStream(this.file);
    this.out.write(MAGIC);
    this.t0 = Date.now();
  }

  write(buf: Buffer): void {
    if (!this.out) return;
    const h = Buffer.alloc(6);
    h.writeUInt32LE(Math.min(0xffffffff, Date.now() - this.t0), 0);
    h.writeUInt16LE(buf.length, 4);
    this.out.write(h);
    this.out.write(buf);
  }

  stop(): void {
    this.out?.end();
    this.out = null;
    this.file = null;
  }

  get active(): boolean { return this.out !== null; }
}

export interface RecordingInfo { file: string; name: string; bytes: number; modified: number }

export function listRecordings(dir: string): RecordingInfo[] {
  try {
    return readdirSync(dir)
      .filter((f) => f.endsWith('.f1rec'))
      .map((f) => { const st = statSync(join(dir, f)); return { file: f, name: basename(f, '.f1rec'), bytes: st.size, modified: st.mtimeMs }; })
      .sort((a, b) => b.modified - a.modified);
  } catch {
    return [];
  }
}

export function deleteRecordings(dir: string): number {
  const list = listRecordings(dir);
  for (const r of list) unlinkSync(join(dir, r.file));
  return list.length;
}

export function readRecording(path: string): { t: number; buf: Buffer }[] {
  const data = readFileSync(path);
  if (!data.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error('Ficheiro de gravação inválido.');
  const out: { t: number; buf: Buffer }[] = [];
  let o = MAGIC.length;
  while (o + 6 <= data.length) {
    const t = data.readUInt32LE(o);
    const len = data.readUInt16LE(o + 4);
    o += 6;
    if (o + len > data.length) break;
    out.push({ t, buf: data.subarray(o, o + len) });
    o += len;
  }
  return out;
}

/** Reproduz uma gravação ao ritmo original (ou acelerado). */
export class Replayer {
  private items: { t: number; buf: Buffer }[] = [];
  private i = 0;
  private clock = 0;
  private timer: NodeJS.Timeout | null = null;
  private last = 0;
  paused = false;
  speed = 1;
  file = '';

  load(path: string): void {
    this.stop();
    this.items = readRecording(path);
    this.file = basename(path);
    this.i = 0;
    this.clock = 0;
  }

  play(emit: (b: Buffer) => void): void {
    this.stop();
    this.last = Date.now();
    this.timer = setInterval(() => {
      const now = Date.now();
      if (!this.paused) this.clock += (now - this.last) * this.speed;
      this.last = now;
      while (this.i < this.items.length && this.items[this.i].t <= this.clock) emit(this.items[this.i++].buf);
      if (this.i >= this.items.length) this.paused = true;
    }, 10);
  }

  seek(fraction: number, emit: (b: Buffer) => void): void {
    const end = this.items[this.items.length - 1]?.t ?? 0;
    const target = Math.max(0, Math.min(1, fraction)) * end;
    if (target < this.clock) { this.i = 0; this.clock = 0; }
    // reproduz até ao ponto, para o estado ficar coerente
    while (this.i < this.items.length && this.items[this.i].t <= target) emit(this.items[this.i++].buf);
    this.clock = target;
  }

  get progress(): number {
    const end = this.items[this.items.length - 1]?.t ?? 0;
    return end ? Math.min(1, this.clock / end) : 0;
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
