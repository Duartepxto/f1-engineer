// Registo de uma volta por distância: uma amostra a cada TRACE_STEP metros.
// O delta compara o tempo da volta atual com o da referência no mesmo ponto da pista.
import { TRACE_STEP, type Trace } from '../../shared/types';

export const CHANNELS = ['t', 'speed', 'throttle', 'brake', 'gear', 'steer', 'ers', 'tFL', 'tFR', 'tRL', 'tRR', 'latG', 'lonG', 'slipF', 'slipR', 'iFL', 'iFR', 'iRL', 'iRR', 'bFL', 'bFR', 'bRL', 'bRR', 'hF', 'hR'] as const;
export type Channel = (typeof CHANNELS)[number];
export type Sample = Record<Channel, number>;

export function emptyTrace(lap: number, length: number): Trace {
  const n = Math.max(1, Math.ceil(length / TRACE_STEP) + 1);
  const make = () => new Array<number | null>(n).fill(null);
  const t: Partial<Trace> = { lap, timeMs: null, valid: true };
  for (const c of CHANNELS) (t as Record<string, unknown>)[c] = make();
  return t as Trace;
}

export function binOf(distance: number): number {
  return Math.max(0, Math.round(distance / TRACE_STEP));
}

/** Guarda a amostra no índice da distância e preenche os buracos desde a última amostra. */
export function record(trace: Trace, bin: number, s: Sample, lastBin: number | null): void {
  if (bin >= trace.t.length) return;
  const prev = lastBin !== null && lastBin < bin && bin - lastBin <= 20 ? lastBin : null;
  for (const c of CHANNELS) {
    const arr = trace[c];
    const v = s[c];
    if (prev !== null) {
      const a = arr[prev];
      if (a !== null && a !== undefined) {
        for (let i = prev + 1; i < bin; i++) arr[i] = a + ((v - a) * (i - prev)) / (bin - prev);
      }
    }
    arr[bin] = v;
  }
}

/** Corta a volta a partir de um ponto (depois de um flashback). */
export function truncate(trace: Trace, fromBin: number): void {
  for (const c of CHANNELS) {
    const arr = trace[c];
    for (let i = Math.max(0, fromBin); i < arr.length; i++) arr[i] = null;
  }
}

/** Valor no índice, ou o mais próximo para trás dentro de 10 amostras. */
export function valueAt(arr: (number | null)[], bin: number): number | null {
  for (let i = Math.min(bin, arr.length - 1); i >= 0 && i > bin - 10; i--) {
    const v = arr[i];
    if (v !== null && v !== undefined) return v;
  }
  return null;
}

/** Proporção das amostras preenchidas: uma referência só conta se a volta foi bem registada. */
export function coverage(trace: Trace): number {
  let n = 0;
  for (const v of trace.t) if (v !== null) n++;
  return n / trace.t.length;
}

/** Reduz uma volta para envio: mantém uma amostra a cada `every` índices. */
export function downsample(trace: Trace | null, every: number): Trace | null {
  if (!trace || every <= 1) return trace;
  const out: Partial<Trace> = { lap: trace.lap, timeMs: trace.timeMs, valid: trace.valid };
  for (const c of CHANNELS) {
    const src = trace[c];
    const dst: (number | null)[] = [];
    for (let i = 0; i < src.length; i += every) {
      const v = src[i];
      dst.push(v === null ? null : Math.round(v * 100) / 100);
    }
    (out as Record<string, unknown>)[c] = dst;
  }
  return out as Trace;
}
