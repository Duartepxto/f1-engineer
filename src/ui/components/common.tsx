// Peças comuns dos widgets: cores, painel e gráficos desenhados em píxeis reais.
import { useId, useState, type CSSProperties, type ReactNode } from 'react';
import { useSize } from './useSize';
import type { WidgetType } from '../../shared/types';

export const C = {
  bg: '#08080c', panel: '#15151e', inner: '#1e1e29', line: '#2c2c3a', line2: '#23232f', field: '#3d3d4e',
  text: '#ffffff', muted: '#a9abbd', red: '#e10600', green: '#00d85a', purple: '#b14cff', yellow: '#ffe600',
  blue: '#3aa0ff', amber: '#ffb020', hot: '#ff3b3b', bad: '#ff4d4d', orange: '#ff7a2e',
};
/** Uma cor por roda, distinguíveis entre si também com daltonismo. */
export const WHEEL_COLORS = ['#3987e5', '#d95926', '#199e70', '#c98500'];
export const WHEEL_NAMES = ['DE', 'DD', 'TE', 'TD'];
export const mono: CSSProperties = { fontFamily: "'Roboto Mono', monospace" };

export const tyreHeat = (x: number) => (x < 85 ? C.blue : x <= 105 ? C.green : x <= 112 ? C.amber : C.hot);
export const brakeHeat = (x: number) => (x < 300 ? C.blue : x <= 800 ? C.green : x <= 1000 ? C.amber : C.hot);
export const wearColor = (x: number) => (x > 60 ? C.hot : x > 40 ? C.amber : C.text);
export const damageColor = (v: number) => (v > 30 ? C.hot : v > 10 ? C.amber : C.green);
export const damageTint = (v: number) => (v > 30 ? '#c23434' : v > 10 ? '#c98a1c' : '#1f9e58');

export interface WidgetProps {
  w: number;
  h: number;
  options?: Record<string, string | boolean>;
  hideHeader?: boolean;
}

export type WidgetComponent = ((p: WidgetProps) => ReactNode) & { type?: WidgetType };

export function Panel(p: { w: number; h: number; title: ReactNode; right?: ReactNode; children: ReactNode; style?: CSSProperties; hideHeader?: boolean; label?: string }) {
  return (
    <section className="w" style={{ width: p.w, height: p.h, ...p.style }} aria-label={p.label ?? (typeof p.title === 'string' ? p.title : undefined)}>
      {!p.hideHeader && (
        <div className="wh"><span>{p.title}</span>{p.right !== undefined && <span>{p.right}</span>}</div>
      )}
      {p.children}
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}

// ---------- gráficos ----------
export interface Series { maxStep?: number; pts: [number, number][]; color: string; width?: number; dash?: string; name?: string }
/** Coordenadas na caixa 1000 × 300; `round` desenha barras com a ponta arredondada e `dot` desenha um ponto no centro. */
export interface Band { x: number; y: number; w: number; h: number; c: string; round?: boolean; dot?: boolean }
export interface SideCell { t: string; c?: string; bold?: boolean; label?: boolean; swatch?: string }
export interface RefLine { y: number; l: string; c?: string }

export function linePath(pts: [number, number][], px: (x: number) => number, py: (y: number) => number, maxStep = Infinity): string {
  let s = '';
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i];
    s += (!i || x - pts[i - 1][0] > maxStep ? 'M' : 'L') + `${px(x).toFixed(1)},${py(y).toFixed(1)}`;
  }
  return s;
}
export function yBand(a: number, b: number, y0: number, y1: number, c: string): Band {
  const t = 300 - ((b - y0) / (y1 - y0)) * 300;
  return { x: 0, y: t, w: 1000, h: Math.max(1.5, 300 - ((a - y0) / (y1 - y0)) * 300 - t), c };
}

interface PlotProps {
  legend: { l: string; c: string }[]; yl: string[]; xl: string[];
  x0: number; x1: number; y0: number; y1: number;
  series: Series[]; bands?: Band[]; refs?: RefLine[];
  /** Etiquetas de x ao centro de cada coluna, para gráficos de barras. */
  columns?: boolean;
  fmt?: (v: number) => string; xfmt?: (x: number) => string; ariaLabel: string;
}

function Plot(p: PlotProps & { w: number; h: number }) {
  const id = useId();
  const [hover, setHover] = useState<number | null>(null);
  const L = Math.max(40, Math.max(...p.yl.map((l) => l.length)) * 7 + 14), R = 34, T = 10, B = 22;
  const W = Math.max(10, p.w - L - R), H = Math.max(10, p.h - T - B);
  const px = (x: number) => L + ((x - p.x0) / (p.x1 - p.x0)) * W;
  const py = (y: number) => T + H - ((y - p.y0) / (p.y1 - p.y0)) * H;
  const lines = p.series.filter((s) => s.pts.length);
  const solid = lines.filter((s) => !s.dash);
  const nameOf = (s: Series) => s.name ?? p.legend.find((l) => l.c === s.color)?.l ?? '';
  const fmt = p.fmt ?? ((v: number) => v.toFixed(1));

  // nome na ponta de cada linha, só quando as pontas estão separadas
  const ends = solid.map((s) => ({ s, x: px(s.pts[s.pts.length - 1][0]), y: py(s.pts[s.pts.length - 1][1]) }))
    .filter((e) => e.y > T - 4 && e.y < T + H + 4).sort((a, b) => a.y - b.y);
  const named = ends.filter((e, i) => nameOf(e.s).length <= 3 && (!i || e.y - ends[i - 1].y > 13) && (i === ends.length - 1 || ends[i + 1].y - e.y > 13));

  const at = hover === null ? [] : solid.flatMap((s) => {
    const q = s.pts.reduce((m, v) => (Math.abs(v[0] - hover) < Math.abs(m[0] - hover) ? v : m));
    return Math.abs(q[0] - hover) <= Math.max(s.maxStep ?? 0, (p.x1 - p.x0) * 0.03) ? [{ s, q }] : [];
  });
  const tipX = hover === null ? 0 : px(at[0]?.q[0] ?? hover);
  return (
    <div style={{ position: 'relative', width: p.w, height: p.h }}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        const f = ((e.clientX - r.left) * (p.w / r.width) - L) / W;
        setHover(f >= 0 && f <= 1 ? p.x0 + f * (p.x1 - p.x0) : null);
      }} onPointerLeave={() => setHover(null)}>
      <svg width={p.w} height={p.h} style={{ display: 'block' }} role="img" aria-label={p.ariaLabel}>
        <defs>
          <clipPath id={id + 'c'}><rect className="reveal" x={L - 6} y={T - 5} width={W + 12} height={H + 10} /></clipPath>
          {solid.length <= 2 && solid.map((s, i) => (
            <linearGradient key={i} id={`${id}g${i}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={s.color} stopOpacity=".22" /><stop offset="1" stopColor={s.color} stopOpacity="0" />
            </linearGradient>
          ))}
        </defs>
        {p.yl.map((l, i) => {
          const y = T + (H * i) / Math.max(1, p.yl.length - 1);
          return <g key={i}><line x1={L} x2={L + W} y1={y} y2={y} stroke={i === p.yl.length - 1 ? C.field : C.line2} />
            <text x={L - 8} y={y + 4} textAnchor="end" className="tick">{l}</text></g>;
        })}
        {p.xl.map((l, i) => {
          const last = p.xl.length - 1, step = Math.ceil((74 * last) / W);
          if (p.columns) return <text key={i} x={L + (W * (i + 0.5)) / p.xl.length} y={T + H + 16} textAnchor="middle" className="tick">{l}</text>;
          if (i !== last && (i % step || last - i < step)) return null;
          return <text key={i} x={L + (last ? (W * i) / last : 0)} y={T + H + 16} textAnchor={i === 0 ? 'start' : i === last ? 'end' : 'middle'} className="tick">{l}</text>;
        })}
        <g clipPath={`url(#${id}c)`}>
          {(p.bands ?? []).map((b, i) => {
            const x = L + (b.x / 1000) * W, y = T + (b.y / 300) * H, w = Math.max(0, (b.w / 1000) * W), h = Math.max(0, (b.h / 300) * H);
            if (b.dot) return <circle key={i} cx={x + w / 2} cy={y + h / 2} r="4.5" fill={b.c} stroke={C.panel} strokeWidth="2" />;
            if (b.round) { const bw = Math.min(24, w), r = Math.min(4, bw / 2, h); return <path key={i} d={`M${x} ${y + h}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + bw - r}Q${x + bw} ${y} ${x + bw} ${y + r}V${y + h}Z`} fill={b.c} />; }
            return <rect key={i} x={x} y={y} width={w} height={h} fill={b.c} />;
          })}
          {solid.length <= 2 && solid.map((s, i) => {
            const cuts: [number, number][][] = [[]];
            s.pts.forEach((q, k) => { if (k && q[0] - s.pts[k - 1][0] > (s.maxStep ?? Infinity)) cuts.push([]); cuts[cuts.length - 1].push(q); });
            return cuts.map((c, k) => c.length > 1 && <path key={`${i}-${k}`} fill={`url(#${id}g${i})`} d={`${linePath(c, px, py)}L${px(c[c.length - 1][0]).toFixed(1)},${T + H}L${px(c[0][0]).toFixed(1)},${T + H}Z`} />);
          })}
          {lines.map((s, i) => <path key={i} d={linePath(s.pts, px, py, s.maxStep)} fill="none" stroke={s.color} strokeWidth={s.width ?? 2} strokeOpacity={s.dash ? 0.65 : 1} strokeDasharray={s.dash} strokeLinecap="round" strokeLinejoin="round" />)}
        </g>
        {(p.refs ?? []).map((r) => (
          <g key={r.l}><line x1={L} x2={L + W} y1={py(r.y)} y2={py(r.y)} stroke={r.c ?? C.muted} strokeWidth="1.5" strokeDasharray="6 4" />
            <text x={L + W - 4} y={py(r.y) - 5} textAnchor="end" className="tick ref">{r.l}</text></g>
        ))}
        {ends.map((e, i) => <circle key={i} cx={e.x} cy={e.y} r="4" fill={e.s.color} stroke={C.panel} strokeWidth="2" />)}
        {named.map((e, i) => <text key={i} x={e.x + 8} y={e.y + 4} className="end-label">{nameOf(e.s)}</text>)}
        {at.length > 0 && <line x1={tipX} x2={tipX} y1={T} y2={T + H} stroke={C.text} strokeOpacity=".5" />}
        {at.map(({ s, q }, i) => <circle key={i} cx={px(q[0])} cy={py(q[1])} r="4.5" fill={s.color} stroke={C.text} strokeWidth="1.5" />)}
      </svg>
      {at.length > 0 && (
        <div className="tip" style={{ top: T, ...(tipX > p.w / 2 ? { right: p.w - tipX + 12 } : { left: tipX + 12 }) }}>
          {p.xfmt && <b>{p.xfmt(at[0].q[0])}</b>}
          {at.map(({ s, q }, i) => <span key={i}><i style={{ background: s.color }} />{nameOf(s)}<em>{fmt(q[1])}</em></span>)}
        </div>
      )}
    </div>
  );
}

export function ChartPanel(p: PlotProps & {
  w: number; h: number; title: string; meta: ReactNode; hideHeader?: boolean;
  side?: { width: number; cols: string; head: string[]; rows: SideCell[][] } | null;
  note?: ReactNode; empty?: ReactNode;
}) {
  const [ref, box] = useSize<HTMLDivElement>(!p.empty);
  const hasSide = !!p.side && p.w >= 500 && p.h >= 200;
  return (
    <Panel w={p.w} h={p.h} title={p.title} right={p.meta} hideHeader={p.hideHeader}>
      {p.empty ? <Empty>{p.empty}</Empty> : <>
        <div className="chart-key">{p.legend.map((l) => <span key={l.l}><i style={{ background: l.c }} />{l.l}</span>)}</div>
        <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>
          <div ref={ref} style={{ flex: 1, minWidth: 0, minHeight: 0, overflow: 'hidden' }}>{box.w > 60 && box.h > 40 && <Plot {...p} w={box.w} h={box.h} />}</div>
          {hasSide && p.side && (
            <div className="chart-side" style={{ width: p.side.width }}>
              {p.side.head.some(Boolean) && <div style={{ gridTemplateColumns: p.side.cols }} className="chart-side-head">{p.side.head.map((c, i) => <span key={i}>{c}</span>)}</div>}
              {p.side.rows.map((r, i) => (
                <div key={i} style={{ gridTemplateColumns: p.side!.cols }}>
                  {r.map((c, k) => <span key={k} data-label={c.label} style={{ color: c.c, fontWeight: c.bold ? 700 : undefined }}>{c.swatch && <i style={{ background: c.swatch }} />}{c.t}</span>)}
                </div>
              ))}
            </div>
          )}
        </div>
        {p.note && p.h >= 230 && <div className="chart-note">{p.note}</div>}
      </>}
    </Panel>
  );
}

export const kmLabels = (lengthM: number) => [0, 0.25, 0.5, 0.75, 1].map((f, i) => (i === 0 ? '0 km' : i === 4 ? `${((lengthM * f) / 1000).toFixed(2)} km` : ((lengthM * f) / 1000).toFixed(2)));

/** Série [fração da volta, valor] a partir de um canal por distância. */
export function channelSeries(arr: (number | null)[] | undefined, map?: (v: number) => number): [number, number][] {
  if (!arr || arr.length < 2) return [];
  const out: [number, number][] = [];
  const n = arr.length - 1;
  for (let i = 0; i <= n; i++) {
    const v = arr[i];
    if (v !== null && v !== undefined) out.push([i / n, map ? map(v) : v]);
  }
  return out;
}
