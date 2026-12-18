// Peças comuns dos widgets, fiéis ao design (painel, cabeçalho de 30 px, gráficos 1000×300).
import type { CSSProperties, ReactNode } from 'react';
import type { WidgetType } from '../../shared/types';

export const C = {
  bg: '#15151e', panel: '#1f1f2b', inner: '#181822', line: '#2c2c3a', line2: '#262634', field: '#38384a',
  text: '#f2f2f7', muted: '#b2b5c7', red: '#e10600', green: '#00d85a', purple: '#d45aff', yellow: '#ffe600',
  blue: '#3aa0ff', amber: '#ffb020', hot: '#ff3b3b', bad: '#ff4d4d', orange: '#ff7a2e',
};
export const WHEEL_COLORS = [C.blue, C.orange, C.text, C.yellow];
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

// ---------- gráfico de linhas com tabela lateral (padrão dos widgets de análise) ----------
export interface Series { maxStep?: number; pts: [number, number][]; color: string; width?: number; dash?: string }
export interface Band { x: number; y: number; w: number; h: number; c: string }
export interface SideCell { t: string; c?: string; bold?: boolean; label?: boolean }

export function chartPath(arr: [number, number][], x0: number, x1: number, y0: number, y1: number, maxStep = Infinity): string {
  return arr.map(([x, y], i) => (!i || x - arr[i-1][0] > maxStep ? "M" : "L") + `${(((x - x0) / (x1 - x0)) * 1000).toFixed(1)},${(300 - ((y - y0) / (y1 - y0)) * 300).toFixed(1)}`).join(' ');
}
export function yBand(a: number, b: number, y0: number, y1: number, c: string): Band {
  const t = 300 - ((b - y0) / (y1 - y0)) * 300;
  const u = 300 - ((a - y0) / (y1 - y0)) * 300;
  return { x: 0, y: t, w: 1000, h: Math.max(1.5, u - t), c };
}

export function ChartPanel(p: {
  w: number; h: number; title: string; meta: ReactNode; hideHeader?: boolean;
  legend: { l: string; c: string }[]; yl: string[]; xl: string[];
  x0: number; x1: number; y0: number; y1: number;
  series: Series[]; bands?: Band[];
  side?: { width: number; cols: string; head: string[]; rows: SideCell[][] } | null;
  note?: ReactNode; ariaLabel: string; empty?: ReactNode;
}) {
  const hasSide = !!p.side && p.w >= 500;
  return (
    <Panel w={p.w} h={p.h} title={p.title} right={p.meta} hideHeader={p.hideHeader}>
      <div style={{ height: 26, flex: 'none', display: 'flex', gap: 14, alignItems: 'center', padding: '0 12px', fontSize: 12, fontWeight: 600, color: C.muted, overflow: 'hidden', whiteSpace: 'nowrap' }}>
        {p.legend.map((l) => (
          <span key={l.l} style={{ display: 'flex', alignItems: 'center', gap: 6 }}><i style={{ width: 14, height: 3, background: l.c, display: 'inline-block' }} />{l.l}</span>
        ))}
      </div>
      {p.empty ? <Empty>{p.empty}</Empty> : (
        <div style={{ flex: 1, display: 'flex', gap: 12, padding: '0 12px 6px', minHeight: 0 }}>
          <div style={{ flex: 1, display: 'flex', gap: 6, minWidth: 0 }}>
            <div style={{ width: 40, flex: 'none', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', paddingBottom: 18, ...mono, fontSize: 11, color: C.muted, textAlign: 'right' }}>
              {p.yl.map((y, i) => <span key={i} style={{ lineHeight: 1 }}>{y}</span>)}
            </div>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
              <svg viewBox="0 0 1000 300" preserveAspectRatio="none" style={{ flex: 1, minHeight: 0, width: '100%', background: C.inner }} role="img" aria-label={p.ariaLabel}>
                <g stroke={C.line2} strokeWidth={1}>
                  {[75, 150, 225].map((y) => <line key={y} x1={0} y1={y} x2={1000} y2={y} vectorEffect="non-scaling-stroke" />)}
                </g>
                {(p.bands ?? []).map((b, i) => <rect key={i} x={b.x} y={b.y} width={Math.max(0, b.w)} height={Math.max(0, b.h)} fill={b.c} />)}
                {p.series.map((s, i) => (
                  <path key={i} d={chartPath(s.pts, p.x0, p.x1, p.y0, p.y1, s.maxStep)} fill="none" stroke={s.color} strokeWidth={s.width ?? 2.5} strokeDasharray={s.dash} vectorEffect="non-scaling-stroke" />
                ))}
              </svg>
              <div style={{ height: 18, flex: 'none', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', ...mono, fontSize: 11, color: C.muted }}>
                {p.xl.map((x, i) => <span key={i}>{x}</span>)}
              </div>
            </div>
          </div>
          {hasSide && p.side && (
            <div style={{ width: p.side.width, flex: 'none', display: 'flex', flexDirection: 'column', borderLeft: `1px solid ${C.line}`, paddingLeft: 12 }}>
              <div style={{ display: 'grid', gridTemplateColumns: p.side.cols, gap: 6, height: 24, alignItems: 'center', fontSize: 11, fontWeight: 700, letterSpacing: '.1em', color: C.muted }}>
                {p.side.head.map((c, i) => <span key={i}>{c}</span>)}
              </div>
              {p.side.rows.map((r, i) => (
                <div key={i} style={{ display: 'grid', gridTemplateColumns: p.side!.cols, gap: 6, height: 30, alignItems: 'center', borderTop: `1px solid ${C.line2}` }}>
                  {r.map((c, k) => c.label
                    ? <span key={k} style={{ fontSize: 13, fontWeight: 600 }}>{c.t}</span>
                    : <span key={k} style={{ ...mono, fontSize: 13, color: c.c ?? C.text, fontWeight: c.bold ? 700 : 400 }}>{c.t}</span>)}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {p.note && <div style={{ flex: 'none', padding: '0 12px 8px', fontSize: 12, color: C.muted }}>{p.note}</div>}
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
