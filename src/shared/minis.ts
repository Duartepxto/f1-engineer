import { MINI_COUNT } from './types';

/**
 * Limites dos 24 minissetores, em metros (25 valores, de 0 ao comprimento da pista).
 * Cada setor é dividido em partes iguais, para nenhum minissetor atravessar a linha de um setor.
 */
export function miniBounds(length: number, s2: number, s3: number): number[] {
  if (!(s2 > 0 && s3 > s2 && length > s3)) return Array.from({ length: MINI_COUNT + 1 }, (_, i) => (length * i) / MINI_COUNT);
  const a = Math.max(1, Math.round((MINI_COUNT * s2) / length));
  const b = Math.max(1, Math.min(MINI_COUNT - a - 1, Math.round((MINI_COUNT * (s3 - s2)) / length)));
  const out: number[] = [];
  for (const [from, to, n] of [[0, s2, a], [s2, s3, b], [s3, length, MINI_COUNT - a - b]]) {
    for (let i = 0; i < n; i++) out.push(from + ((to - from) * i) / n);
  }
  return [...out, length];
}
