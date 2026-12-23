// Mapa da pista em píxeis: asfalto, minissetores, setores, curvas, meta e carros.
import { useMemo } from 'react';
import type { LapState, TrackMap } from '../../shared/types';
import { miniBounds } from '../../shared/minis';
import { C } from './common';

export const MS_COLOR = { invalid: C.bad, baseline: C.blue, purple: C.purple, green: C.green, yellow: C.yellow, current: C.text } as const;

export interface MapCar { id: number; f: number; color: string; code?: string; player?: boolean }
type P = [number, number];

export function useTrack(map: TrackMap | null, w: number, h: number, pad: number) {
  return useMemo(() => {
    if (!map || map.points.length < 10 || w < 40 || h < 40) return null;
    const W = w - pad * 2, H = h - pad * 2;
    const { minX, maxX, minZ, maxZ } = map.bounds;
    const dx = maxX - minX || 1, dz = maxZ - minZ || 1;
    // roda 90° quando a pista aproveita muito melhor o espaço deitada (ou em pé)
    const k0 = Math.min(W / dx, H / dz), k1 = Math.min(W / dz, H / dx);
    const turn = k1 > k0 * 1.6;
    const k = turn ? k1 : k0;
    const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
    const pts = map.points.map(([x, z]): P => (turn ? [w / 2 + (z - cz) * k, h / 2 - (x - cx) * k] : [w / 2 + (x - cx) * k, h / 2 + (z - cz) * k]));
    const n = pts.length;
    const at = (f: number): P => {
      const x = (((f % 1) + 1) % 1) * (map.complete ? n : n - 1);
      const a = pts[Math.floor(x) % n], b = pts[(Math.floor(x) + 1) % n], t = x % 1;
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    };
    const seg = (a: number, b: number) => {
      const out = [at(a)];
      for (let i = Math.floor(a * n) + 1; i < b * n; i++) out.push(pts[i % n]);
      out.push(at(Math.min(b, 0.99999)));
      return 'M' + out.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L');
    };
    const normal = (f: number): P => {
      const a = at(f - 0.002), b = at(f + 0.002), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    };
    /** Direção para o lado de fora da curva. */
    const outside = (f: number): P => {
      const p = at(f), a = at(f - 0.008), b = at(f + 0.008);
      const v: P = [p[0] - (a[0] + b[0]) / 2, p[1] - (a[1] + b[1]) / 2], l = Math.hypot(...v);
      if (l > 0.6) return [v[0] / l, v[1] / l];
      const q = normal(f), s = (p[0] - w / 2) * q[0] + (p[1] - h / 2) * q[1] < 0 ? -1 : 1;
      return [q[0] * s, q[1] * s];
    };
    let px = 0;
    for (let i = 1; i < n; i++) px += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const d = 'M' + pts.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L') + (map.complete ? 'Z' : '');
    return { pts, d, at, seg, normal, outside, px };
  }, [map, w, h, pad]);
}

/** Só a silhueta, para cabeçalhos e listas. */
export function TrackOutline({ map, w, h }: { map: TrackMap | null; w: number; h: number }) {
  const t = useTrack(map, w, h, 6);
  if (!t) return null;
  const [x, y] = t.at(0);
  return <svg className="circuit" width={w} height={h} role="img" aria-label="Traçado da pista">
    <path key={map!.trackId} className="draw" pathLength={1} d={t.d} fill="none" stroke="#fff" strokeWidth="3.5" strokeLinejoin="round" />
    <circle cx={x} cy={y} r="4.5" fill={C.red} />
  </svg>;
}

export function TrackView({ map, w, h, length, s2, s3, minis, sectors, cars = [], zones = [], flag, corners = true, label }: {
  map: TrackMap | null; w: number; h: number; length: number; s2: number; s3: number;
  minis?: LapState['miniSectors']; sectors?: (string | null)[]; cars?: MapCar[];
  zones?: { start: number; end: number }[]; flag?: string | null; corners?: boolean; label: string;
}) {
  const small = Math.min(w, h) < 240;
  const t = useTrack(map, w, h, small ? 18 : 36);
  const bounds = useMemo(() => miniBounds(length, s2, s3).map((b) => b / length), [length, s2, s3]);
  const labels = useMemo(() => {
    if (!t || !map || !corners || small) return [];
    // curvas muito juntas: fica a primeira, para os números não se taparem
    const placed: P[] = [];
    return map.corners.flatMap((c) => {
      const p = t.at(c.f), o = t.outside(c.f);
      const clear = (q: P) => !placed.some((r) => Math.hypot(r[0] - q[0], r[1] - q[1]) < 17) && t.pts.every((r) => Math.hypot(r[0] - q[0], r[1] - q[1]) > 13);
      const q = [19, -19, 26].map((k): P => [p[0] + o[0] * k, p[1] + o[1] * k]).find(clear);
      if (!q) return [];
      placed.push(q);
      return [{ ...c, x: q[0], y: q[1] }];
    });
  }, [t, map, corners, small]);
  if (!t) return null;
  const road = small ? 7 : 11;
  const gap = 1.5 / t.px;
  const me = cars.find((c) => c.player);
  const tagged = cars.filter((c) => c.code).map((c) => c.id);
  const split = s2 > 0 && s3 > s2 ? [s2 / length, s3 / length] : [];
  return (
    <svg width={w} height={h} style={{ display: 'block' }} role="img" aria-label={label}>
      <path d={t.d} fill="none" stroke={flag ?? '#fff'} strokeOpacity={flag ? 1 : 0.85} strokeWidth={road + 4} strokeLinejoin="round" className={flag ? 'map-flag' : undefined} />
      <path d={t.d} fill="none" stroke="#2a2a37" strokeWidth={road} strokeLinejoin="round" />
      {minis?.map((m, i) => {
        if (!m) return null;
        const end = m === 'current' ? Math.min(bounds[i + 1], Math.max(bounds[i] + gap * 2, me?.f ?? bounds[i + 1])) : bounds[i + 1];
        return <path key={`${i}${m}`} className={m === 'current' ? undefined : 'pop'} d={t.seg(bounds[i] + gap, end - gap)} fill="none" stroke={MS_COLOR[m]} strokeOpacity={m === 'current' ? 0.5 : 1} strokeWidth={road - 2} strokeLinejoin="round" />;
      })}
      {sectors?.map((c, i) => {
        const b = [0, ...split, 1];
        return c && split.length ? <path key={i} className="pop" d={t.seg(b[i] + gap, b[i + 1] - gap)} fill="none" stroke={c} strokeWidth={road - 2} strokeLinejoin="round" /> : null;
      })}
      {zones.map((z, i) => <path key={i} className="map-flag" d={t.seg(z.start, z.end)} fill="none" stroke={C.yellow} strokeWidth={road + 6} strokeLinejoin="round" />)}
      {split.map((f, i) => {
        const p = t.at(f), n = t.normal(f), o = t.outside(f);
        return <g key={f}>
          <line x1={p[0] - n[0] * 11} y1={p[1] - n[1] * 11} x2={p[0] + n[0] * 11} y2={p[1] + n[1] * 11} stroke="#fff" strokeWidth="3" />
          {!small && <text x={p[0] - o[0] * 24} y={p[1] - o[1] * 24 + 4} textAnchor="middle" className="map-sector">S{i + 2}</text>}
        </g>;
      })}
      {(() => {
        const p = t.at(0), n = t.normal(0), a = Math.atan2(n[1], n[0]) * 180 / Math.PI;
        const s = small ? 3 : 4;
        return <g transform={`translate(${p[0]} ${p[1]}) rotate(${a})`} aria-label="Meta">
          <rect x={-s * 3} y={-s} width={s * 6} height={s * 2} fill="#fff" />
          {[0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x={-s * 3 + i * s} y={i % 2 ? 0 : -s} width={s} height={s} fill="#08080c" />)}
        </g>;
      })()}
      {labels.map((c) => <text key={c.n} x={c.x} y={c.y + 4} textAnchor="middle" className="map-corner"><title>{c.name ? `Curva ${c.n} · ${c.name}` : `Curva ${c.n}`}</title>{c.n}</text>)}
      {[...cars].sort((a, b) => Number(!!a.player) - Number(!!b.player) || Number(!!a.code) - Number(!!b.code)).map((c) => {
        const p = t.at(c.f);
        const big = c.player || c.code;
        // quem vai à frente fica com a etiqueta de um lado, quem vem atrás do outro
        const v = t.normal(me?.f ?? c.f), k = tagged.indexOf(c.id) ? -1 : 1;
        return <g key={c.id} className="map-car" style={{ transform: `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px)` }}>
          {c.player && <circle r={small ? 8 : 12} fill={c.color} className="map-pulse" />}
          <circle r={c.player ? (small ? 6 : 8.5) : big ? 7 : 4.5} fill={c.color} stroke={c.player ? '#fff' : '#08080c'} strokeWidth={c.player ? 3 : 1.5} />
          {c.code && !small && <g className="map-tag" style={{ transform: `translate(${(v[0] * k * 40).toFixed(1)}px,${(v[1] * k * 28).toFixed(1)}px)` }}>
            <rect x="-20" y="-9" width="40" height="18" fill="#08080c" /><rect x="-20" y="-9" width="4" height="18" fill={c.color} />
            <text x="2" y="4.5" textAnchor="middle">{c.code}</text>
          </g>}
        </g>;
      })}
    </svg>
  );
}
