// Traçados guardados na app: aparecem assim que o jogo diz qual é a pista.
import data from './tracks.json';
import type { TrackCorner } from '../../shared/types';

export type Points = [number, number][];
interface StoredTrack { sectors: [number, number] | null; corners: TrackCorner[]; points: Points }

export function storedTrack(id: number): StoredTrack | null {
  return (data as unknown as Record<string, StoredTrack>)[id] ?? null;
}

/**
 * Encaixa o traçado medido no jogo sobre o guardado (rotação, escala, translação e espelho).
 * Os dois começam na meta, por isso o ponto a x % da volta de um corresponde ao mesmo x % do outro.
 * O mapa mantém a orientação e só ganha precisão. rms é o desvio médio em metros.
 */
export function alignTrack(measured: Points, base: Points): { points: Points; rms: number } {
  const n = 120;
  const pick = (p: Points, k: number) => p[Math.round((k / n) * p.length) % p.length];
  const centre = (p: Points) => p.reduce((s, q) => [s[0] + q[0] / n, s[1] + q[1] / n] as [number, number], [0, 0] as [number, number]);
  const to = Array.from({ length: n }, (_, k) => pick(base, k));
  const ct = centre(to);
  let best = { points: measured, rms: Infinity };
  for (const flip of [1, -1]) {
    const from = Array.from({ length: n }, (_, k) => { const [x, y] = pick(measured, k); return [x * flip, y] as [number, number]; });
    const cf = centre(from);
    let c = 0, s = 0, v = 0;
    from.forEach(([x, y], i) => {
      const a = x - cf[0], b = y - cf[1], u = to[i][0] - ct[0], w = to[i][1] - ct[1];
      c += a * u + b * w; s += a * w - b * u; v += a * a + b * b;
    });
    if (!v) continue;
    c /= v; s /= v;
    const map = ([x, y]: [number, number]): [number, number] => {
      const a = x * flip - cf[0], b = y - cf[1];
      return [+(c * a - s * b + ct[0]).toFixed(1), +(s * a + c * b + ct[1]).toFixed(1)];
    };
    const sum = to.reduce((e, q, k) => { const p = map(pick(measured, k)); return e + (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2; }, 0);
    const rms = Math.sqrt(sum / n);
    if (rms < best.rms) best = { points: measured.map(map), rms };
  }
  return best;
}
