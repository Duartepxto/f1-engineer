// Codec binário orientado por esquema. Cada pacote do F1 25 é descrito uma vez
// (campos, tipos e repetições) e o mesmo esquema serve para ler e para escrever.
// Tudo é little-endian e sem alinhamento (structs "packed" da especificação da EA).

export type Prim = 'u8' | 'i8' | 'u16' | 'i16' | 'u32' | 'f32' | 'f64' | 'u64';
export type FieldType = Prim | { str: number } | Schema;
export type Field = readonly [name: string, type: FieldType, count?: number];
export type Schema = readonly Field[];

const PRIM_SIZE: Record<Prim, number> = { u8: 1, i8: 1, u16: 2, i16: 2, u32: 4, f32: 4, f64: 8, u64: 8 };

const sizeCache = new WeakMap<Schema, number>();

export function typeSize(t: FieldType): number {
  if (typeof t === 'string') return PRIM_SIZE[t];
  if ('str' in t) return t.str;
  return sizeOf(t);
}

export function sizeOf(schema: Schema): number {
  const cached = sizeCache.get(schema);
  if (cached !== undefined) return cached;
  let n = 0;
  for (const [, t, count] of schema) n += typeSize(t) * (count ?? 1);
  sizeCache.set(schema, n);
  return n;
}

function readPrim(b: Buffer, o: number, t: Prim): number | bigint {
  switch (t) {
    case 'u8': return b.readUInt8(o);
    case 'i8': return b.readInt8(o);
    case 'u16': return b.readUInt16LE(o);
    case 'i16': return b.readInt16LE(o);
    case 'u32': return b.readUInt32LE(o);
    case 'f32': return b.readFloatLE(o);
    case 'f64': return b.readDoubleLE(o);
    case 'u64': return b.readBigUInt64LE(o);
  }
}

function writePrim(b: Buffer, o: number, t: Prim, v: unknown): void {
  const n = typeof v === 'bigint' ? v : Number(v ?? 0);
  switch (t) {
    case 'u8': b.writeUInt8(clampInt(n, 0, 255), o); break;
    case 'i8': b.writeInt8(clampInt(n, -128, 127), o); break;
    case 'u16': b.writeUInt16LE(clampInt(n, 0, 65535), o); break;
    case 'i16': b.writeInt16LE(clampInt(n, -32768, 32767), o); break;
    case 'u32': b.writeUInt32LE(clampInt(n, 0, 4294967295), o); break;
    case 'f32': b.writeFloatLE(Number(n) || 0, o); break;
    case 'f64': b.writeDoubleLE(Number(n) || 0, o); break;
    case 'u64': b.writeBigUInt64LE(typeof n === 'bigint' ? n : BigInt(Math.max(0, Math.trunc(Number(n) || 0))), o); break;
  }
}

function clampInt(v: number | bigint, lo: number, hi: number): number {
  const n = Math.round(Number(v) || 0);
  return n < lo ? lo : n > hi ? hi : n;
}

function readOne(b: Buffer, o: number, t: FieldType): unknown {
  if (typeof t === 'string') return readPrim(b, o, t);
  if ('str' in t) {
    const raw = b.subarray(o, o + t.str);
    const end = raw.indexOf(0);
    return raw.subarray(0, end < 0 ? raw.length : end).toString('utf8');
  }
  return read(b, o, t);
}

function writeOne(b: Buffer, o: number, t: FieldType, v: unknown): void {
  if (typeof t === 'string') return writePrim(b, o, t, v);
  if ('str' in t) {
    b.fill(0, o, o + t.str);
    Buffer.from(String(v ?? ''), 'utf8').copy(b, o, 0, t.str - 1);
    return;
  }
  write(b, o, t, (v ?? {}) as Record<string, unknown>);
}

/** Lê um struct a partir de `offset`. Campos com repetição dão arrays. */
export function read<T = Record<string, unknown>>(b: Buffer, offset: number, schema: Schema): T {
  const out: Record<string, unknown> = {};
  let o = offset;
  for (const [name, t, count] of schema) {
    const size = typeSize(t);
    if (count === undefined) {
      out[name] = readOne(b, o, t);
      o += size;
    } else {
      const arr = new Array(count);
      for (let i = 0; i < count; i++) { arr[i] = readOne(b, o, t); o += size; }
      out[name] = arr;
    }
  }
  return out as T;
}

/** Escreve um struct em `offset`. Campos em falta ficam a zero. */
export function write(b: Buffer, offset: number, schema: Schema, value: Record<string, unknown>): void {
  let o = offset;
  for (const [name, t, count] of schema) {
    const size = typeSize(t);
    const v = value[name];
    if (count === undefined) {
      writeOne(b, o, t, v);
      o += size;
    } else {
      const arr = Array.isArray(v) ? v : [];
      for (let i = 0; i < count; i++) { writeOne(b, o, t, arr[i]); o += size; }
    }
  }
}

export function encode(schema: Schema, value: Record<string, unknown>): Buffer {
  const b = Buffer.alloc(sizeOf(schema));
  write(b, 0, schema, value);
  return b;
}
