import { Sectors } from '../components/Sectors';
// Widgets de tempo e volta: tempos, delta, relógio, telemetria vs referência, curvas, ritmo e gaps.
import { useId, useMemo, useState } from 'react';
import { useStore, useUnits, EMPTY } from '../store';
import { formatLap, compound } from '../../shared/f1';
import { useSize } from '../components/useSize';
import { Tyre } from '../components/Tyre';
import { Panel, Empty, ChartPanel, C, mono, yBand, linePath, type WidgetProps, type Series, type SideCell } from '../components/common';
import type { LapState, ComparisonTrace, TrackCorner } from '../../shared/types';

const s3 = (ms: number) => (ms / 1000).toFixed(3);
const s2 = (ms: number) => (ms / 1000).toFixed(2);
const sign = (v: number, d = 3) => (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(v).toFixed(d);
const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function sectorColor(v: number, i: number, lap: LapState): string {
  const sb = lap.sessionBestSectors[i];
  const pb = lap.bestSectors[i];
  if (sb !== null && v <= sb) return C.purple;
  if (pb === null || v <= pb) return C.green;
  return C.yellow;
}

// ---------- Tempos de volta ----------
export function WLaps({ w, h, options, hideHeader }: WidgetProps) {
  const lap = useStore((s) => s.snap?.lap);
  const laps = useStore((s) => s.snap?.laps);
  const me = useStore((s) => s.snap?.tower.find((r) => r.isPlayer));
  const onlyCurrent = options?.variante === 'Só volta atual';
  if (!lap) return <Panel w={w} h={h} title="TEMPOS DE VOLTA" hideHeader={hideHeader}><Empty>À espera de dados de volta do jogo.</Empty></Panel>;
  const best = lap.bestMs;
  const elapsed = [lap.sectorMs[0] ?? 0, (lap.sectorMs[0] ?? 0) + (lap.sectorMs[1] ?? 0)];
  const secs = [0, 1, 2].map((i) => {
    const done = lap.sectorMs[i];
    const pb = lap.bestSectors[i];
    if (done !== null && done !== undefined && lap.sector - 1 > i) {
      const d = pb !== null ? (done - pb) / 1000 : null;
      return { l: `S${i + 1}`, v: s3(done), c: sectorColor(done, i, lap), d: d === null ? '' : (d > 0 ? '+' : '') + d.toFixed(3) };
    }
    if (lap.sector - 1 === i) return { l: `S${i + 1}`, v: ((lap.currentMs - (i ? elapsed[i - 1] : 0)) / 1000).toFixed(1), c: C.text, d: 'em curso' };
    return { l: `S${i + 1}`, v: '—', c: C.line, d: pb ? `melhor ${s3(pb)}` : '' };
  });
  const list = (laps ?? []).slice().reverse();
  const large = options?.variante === 'Lista grande';
  const showS = w >= (large ? 580 : 440);
  const narrow = w < (large ? 415 : 340);
  return (
    <Panel w={w} h={h} style={{ containerType: "size" }} title="TEMPOS DE VOLTA" right={best ? `Melhor ${formatLap(best)}${lap.bestLapNum ? ` · V${lap.bestLapNum}` : ''}` : 'Sem volta válida'} hideHeader={hideHeader}>
      <div className="lap-card" data-invalid={lap.invalid}>
        <div><i style={{ background: me?.color ?? C.red }} /><b>{me?.code ?? 'EU'}</b><span>P{lap.position || '—'}</span>{me && !!me.compound && <Tyre visual={me.compound} size={20} />}<span>V{lap.num}</span></div>
        <strong>{lap.currentMs > 0 ? formatLap(Math.floor(lap.currentMs / 100) * 100).slice(0, -2) : '0.0'}</strong>
        {lap.invalid && <em>Volta inválida</em>}
      </div>
      {!large && <Sectors readings={secs} invalid={lap.invalid} />}
      {!onlyCurrent && (
        <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '10px 14px 0', display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', height: 24, alignItems: 'center', fontSize: 11, fontWeight: 700, letterSpacing: '.1em', color: C.muted, borderBottom: `1px solid ${C.line}` }}>
            <span style={{ width: 44 }}>V</span><span style={{ width: large ? 122 : 100 }}>TEMPO</span>{showS ? <><span style={{ flex: 1, textAlign: 'right' }}>S1</span><span style={{ flex: 1, textAlign: 'right' }}>S2</span><span style={{ flex: 1, textAlign: 'right' }}>S3</span></> : <span style={{ flex: 1, textAlign: 'right' }}>Δ MELHOR</span>}<span style={{ display: narrow ? 'none' : undefined, width: 76, textAlign: 'right' }}>ESTADO</span>
          </div>
          {list.length === 0 && <Empty>Ainda sem voltas completas.</Empty>}
          {list.map((l) => {
            const isBest = l.valid && l.timeMs === best;
            const c = isBest ? C.green : !l.valid ? C.muted : C.text;
            return (
              <div key={l.n} style={{ display: 'flex', height: large ? 42 : 30, flex: 'none', alignItems: 'center', ...mono, fontSize: large ? 20 : 14, borderBottom: `1px solid ${C.line2}` }}>
                <span style={{ width: 44, color: C.muted }}>V{l.n}</span>
                <span style={{ width: large ? 122 : 100, color: !l.valid && narrow ? C.bad : c, fontWeight: large ? 600 : 500 }}>{formatLap(l.timeMs)}</span>
                {showS ? <>
                  <span style={{ flex: 1, textAlign: 'right' }}>{l.s1 ? s2(l.s1) : '—'}</span>
                  <span style={{ flex: 1, textAlign: 'right' }}>{l.s2 ? s2(l.s2) : '—'}</span>
                  <span style={{ flex: 1, textAlign: 'right' }}>{l.s3 ? s2(l.s3) : '—'}</span>
                </> : <span style={{ flex: 1, textAlign: 'right', color: C.muted }}>{!l.valid ? 'Inv.' : isBest ? 'PB' : best ? `+${s3(l.timeMs - best)}` : '—'}</span>}
                <span style={{ display: narrow ? 'none' : undefined, width: 76, textAlign: 'right', fontFamily: 'var(--sans)', fontSize: 12, fontWeight: 700, color: !l.valid ? C.bad : isBest ? C.green : C.muted }}>{!l.valid ? 'LIMITES' : isBest ? 'MELHOR' : l.pit ? 'BOX' : ''}</span>
              </div>
            );
          })}
        </div>
      )}
    </Panel>
  );
}

// ---------- Delta ----------
/** Delta ao longo da volta: verde abaixo da linha (a ganhar), vermelho acima (a perder). */
function DeltaTrace({ w, h, delta, scale, marks = [] }: { w: number; h: number; delta: (number | null)[]; scale: number; marks?: number[] }) {
  const id = useId();
  const n = Math.max(1, delta.length - 1), mid = h / 2;
  const y = (v: number) => mid - Math.max(-1, Math.min(1, v / scale)) * (mid - 3);
  const runs: [number, number][][] = [[]];
  delta.forEach((v, i) => { if (v === null) { if (runs[runs.length - 1].length) runs.push([]); } else runs[runs.length - 1].push([(i / n) * w, y(v)]); });
  const line = (r: [number, number][]) => 'M' + r.map((q) => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join('L');
  const area = (r: [number, number][]) => `${line(r)}L${r[r.length - 1][0].toFixed(1)},${mid}L${r[0][0].toFixed(1)},${mid}Z`;
  const good = runs.filter((r) => r.length > 1);
  return (
    <svg width={w} height={h} style={{ display: 'block' }} aria-hidden="true">
      <clipPath id={id + 'u'}><rect width={w} height={mid} /></clipPath><clipPath id={id + 'd'}><rect y={mid} width={w} height={mid} /></clipPath>
      {marks.map((m) => <line key={m} x1={m * w} x2={m * w} y1="0" y2={h} stroke={C.line} />)}
      <line x1="0" x2={w} y1={mid} y2={mid} stroke={C.field} />
      {([['u', C.hot], ['d', C.green]] as const).map(([k, c]) => <g key={k} clipPath={`url(#${id}${k})`}>
        {good.map((r, i) => <g key={i}><path d={area(r)} fill={c} fillOpacity=".25" /><path d={line(r)} fill="none" stroke={c} strokeWidth="2" strokeLinejoin="round" /></g>)}
      </g>)}
    </svg>
  );
}
const niceScale = (m: number) => (m <= 0.25 ? 0.25 : m <= 0.5 ? 0.5 : m <= 1 ? 1 : m <= 2 ? 2 : 5);
function deltaOf(cur: ComparisonTrace | null | undefined, ref: ComparisonTrace | null | undefined): (number | null)[] {
  return cur ? cur.t.map((t, i) => { const r = ref?.t[i]; return t != null && r != null ? (t - r) / 1000 : null; }) : [];
}

export function WDelta({ w, h, options, hideHeader }: WidgetProps) {
  const lap = useStore((s) => s.snap?.lap);
  const session = useStore((s) => s.snap?.session);
  const cur = useStore((s) => s.heavy?.current);
  const ref = useStore((s) => s.heavy?.reference);
  const [box, size] = useSize<HTMLDivElement>();
  const numberOnly = options?.variante === 'Só número';
  const ds = lap?.deltaMs == null ? null : lap.deltaMs / 1000;
  const fast = ds !== null && ds < 0;
  const col = ds === null || ds === 0 ? C.text : fast ? C.green : C.bad;
  const delta = useMemo(() => deltaOf(cur, ref), [cur, ref]);
  const scale = niceScale(Math.max(Math.abs(ds ?? 0), ...delta.map((d) => Math.abs(d ?? 0))));
  const L = session?.trackLength || 1;
  const trace = size.h >= 64;
  return (
    <Panel w={w} h={h} title="DELTA" right={lap?.refLabel ?? 'Referência'} hideHeader={hideHeader}>
      <div className="delta">
        <strong style={{ color: col, fontSize: Math.min(52, h * 0.42, w * 0.09) }}>{ds === null ? '—' : (fast ? '−' : '+') + Math.abs(ds).toFixed(3)}</strong>
        {!numberOnly && (
          <div ref={box} className="delta-plot">
            <div className="delta-bar"><i style={{ background: fast ? C.green : C.hot, transform: `scaleX(${Math.max(-1, Math.min(1, (ds ?? 0) / scale))})` }} /></div>
            {trace && <DeltaTrace w={size.w} h={size.h - 30} delta={delta} scale={scale} marks={session ? [session.sector2Start / L, session.sector3Start / L] : []} />}
            <div className="delta-scale">{trace && session ? [0, session.sector2Start / L, session.sector3Start / L].map((x, i) => <span key={i} style={{ position: 'absolute', left: `${x * 100}%` }}>S{i + 1}{i === 2 && ` · ±${scale} s`}</span>) : <><span>−{scale}</span><span>0</span><span>+{scale}</span></>}</div>
          </div>
        )}
        <div className="delta-ref"><span>{lap?.refLap ? `Volta ${lap.refLap}` : 'Sem volta válida'}</span><b>{formatLap(lap?.refLapMs)}</b></div>
      </div>
    </Panel>
  );
}

// ---------- Relógio da sessão ----------
const DRIVER_STATUS = ['Na garagem', 'Volta lançada', 'Volta de entrada', 'Volta de saída', 'Em pista'];
export function WSession({ w, h }: WidgetProps) {
  const session = useStore((s) => s.snap?.session);
  const lap = useStore((s) => s.snap?.lap);
  const car = useStore((s) => s.snap?.car);
  const sets = useStore((s) => s.snap?.tyreSets);
  const units = useUnits();
  if (!session) return <Panel w={w} h={h} title="SESSÃO"><Empty>À espera da sessão.</Empty></Panel>;
  let label: string, big: string, f1: string, f2: string, prog: number;
  if (session.type === 18) {
    label = 'CONTRARRELÓGIO';
    big = `Volta ${lap?.num ?? '—'}`;
    f1 = lap?.bestMs ? `Melhor ${formatLap(lap.bestMs)}` : 'Sem volta válida';
    f2 = session.trackName;
    prog = lap?.lapFraction ?? 0;
  } else if (session.kind === 'corrida') {
    label = 'CORRIDA · VOLTAS';
    big = `${lap?.num ?? 0} / ${session.totalLaps}`;
    f1 = `Decorrido ${mmss(Math.max(0, session.duration - session.timeLeft))}`;
    f2 = `Pista ${units.temp(session.trackTemp)} ${units.tempUnit} · ${session.weather >= 3 ? 'molhada' : 'seca'}`;
    prog = session.totalLaps ? ((lap?.num ?? 1) - 1 + (lap?.lapFraction ?? 0)) / session.totalLaps : 0;
  } else {
    label = `${session.name.toUpperCase()} · TEMPO RESTANTE`;
    big = mmss(session.timeLeft);
    prog = session.duration ? 1 - session.timeLeft / session.duration : 0;
    if (session.kind === 'quali') {
      const softs = (sets ?? []).filter((t) => t.visual === 16 && t.available && t.wear === 0).length;
      f1 = `Macios novos: ${softs} ${softs === 1 ? 'jogo' : 'jogos'}`;
      f2 = `Estado: ${(DRIVER_STATUS[lap?.driverStatus ?? 4] ?? 'Em pista').toLowerCase()}`;
    } else {
      f1 = `Melhor ${formatLap(lap?.bestMs)} · volta ${lap?.num ?? 0}`;
      f2 = `Voltas no stint: ${car?.tyreAge ?? 0} · ${compound(car?.compoundVisual ?? 0).name}`;
    }
  }
  return (
    <section className="w" style={{ width: w, height: h }} aria-label="Relógio da sessão">
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 20, padding: '0 16px', minHeight: 0 }}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          <span className="lbl12">{label}</span>
          <span style={{ ...mono, fontSize: Math.min(48, h * 0.42), fontWeight: 700, lineHeight: 1.05, letterSpacing: '-.04em' }}>{big}</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, fontSize: 14, color: C.muted, whiteSpace: 'nowrap' }}>
          <span>{f1}</span><span>{f2}</span>
        </div>
      </div>
      <div style={{ height: 4, background: C.line, flex: 'none' }}><div style={{ height: 4, width: `${Math.max(0, Math.min(1, prog)) * 100}%`, background: C.red }} /></div>
    </section>
  );
}

// ---------- Telemetria vs referência ----------
const at = (arr: (number | null)[] | undefined, i: number) => {
  if (!arr) return null;
  for (let k = Math.min(i, arr.length - 1); k >= 0 && k > i - 6; k--) if (arr[k] !== null && arr[k] !== undefined) return arr[k] as number;
  return null;
};
export interface TrackMarks { corners: TrackCorner[]; s2: number; s3: number }

/** Curvas e setores da pista em uso, para marcar os gráficos. */
export function useMarks(): TrackMarks | undefined {
  const map = useStore((s) => s.heavy?.map);
  const session = useStore((s) => s.snap?.session);
  return map && session ? { corners: map.corners, s2: session.sector2Start / session.trackLength, s3: session.sector3Start / session.trackLength } : undefined;
}

export function WCompare(props: WidgetProps) {
  const heavy = useStore((s) => s.heavy);
  const lap = useStore((s) => s.snap?.lap);
  const length = useStore((s) => s.snap?.session?.trackLength ?? 5000);
  const marks = useMarks();
  return <Comparison {...props} cur={heavy?.current ?? null} reference={heavy?.reference ?? null} length={length} lap={lap} marks={marks} />;
}

export function Comparison({ w, h, options, hideHeader, cur, reference: ref, length, lap, marks, onCursor }: WidgetProps & {
  cur: ComparisonTrace | null; reference: ComparisonTrace | null; length: number;
  lap?: Pick<LapState, 'refLabel' | 'lapFraction'> | null; marks?: TrackMarks; onCursor?(f: number | null): void;
}) {
  const units = useUnits();
  const [box, size] = useSize<HTMLDivElement>(!!cur);
  const [hover, setHover] = useState<number | null>(null);
  const speedOnly = options?.variante === 'Só velocidade';
  const delta = useMemo(() => deltaOf(cur, ref), [cur, ref]);
  const title = `TELEMETRIA · VOLTA ${cur?.lap ?? '—'}`;
  if (!cur) return <Panel w={w} h={h} title={title} hideHeader={hideHeader}><Empty>Completa uma volta para comparar.</Empty></Panel>;
  const n = cur.speed.length - 1;
  const pos = Math.min(n, hover ?? Math.round((lap?.lapFraction ?? 0) * n));
  const live = hover === null && !options?.previous && lap;
  const scale = niceScale(Math.max(...delta.map((d) => Math.abs(d ?? 0)), 0));
  const vTop = Math.ceil(Math.max(300, ...[...(ref?.speed ?? []), ...cur.speed].map((v) => v ?? 0)) / 50) * 50;
  const L = 44, T = 20, B = 20, gap = 10;
  const W = Math.max(10, size.w - L - 10), H = Math.max(10, size.h - T - B);
  const all = [
    { l: 'Velocidade', k: 'speed' as const, lo: 50, hi: vTop, ticks: [100, 200, 300], flex: 18, f: (v: number) => String(units.speed(v)) },
    ...(ref ? [{ l: 'Delta', k: 'delta' as const, lo: -scale, hi: scale, ticks: [-scale, scale], flex: 7, f: (v: number) => (v > 0 ? '+' : '−') + Math.abs(v) }] : []),
    { l: 'Acelerador', k: 'throttle' as const, lo: -4, hi: 104, ticks: [0, 100], flex: 6, f: String },
    { l: 'Travão', k: 'brake' as const, lo: -4, hi: 104, ticks: [0, 100], flex: 6, f: String },
    { l: 'Mudança', k: 'gear' as const, lo: 0.5, hi: 8.5, ticks: [2, 5, 8], flex: 6, f: String },
  ];
  const bands = speedOnly ? all.slice(0, ref ? 2 : 1) : all;
  const flex = bands.reduce((s, b) => s + b.flex, 0);
  const usable = H - gap * (bands.length - 1);
  let top = T;
  const rows = bands.map((b) => { const r = { ...b, y: top, h: (usable * b.flex) / flex }; top += r.h + gap; return r; });
  const px = (i: number) => L + (i / n) * W;
  const path = (arr: (number | null)[], r: typeof rows[number]) => linePath(arr.flatMap((v, i) => (v == null || !Number.isFinite(v) ? [] : [[i, v] as [number, number]])), px, (v) => r.y + r.h - ((v - r.lo) / (r.hi - r.lo)) * r.h, 1.5);
  const read = [
    { l: units.speedLabel, a: at(cur.speed, pos), b: at(ref?.speed, pos), f: (v: number) => String(units.speed(v)) },
    { l: 'Acelerador', a: at(cur.throttle, pos), b: at(ref?.throttle, pos), f: (v: number) => `${Math.round(v)}%` },
    { l: 'Travão', a: at(cur.brake, pos), b: at(ref?.brake, pos), f: (v: number) => `${Math.round(v)}%` },
    { l: 'Mudança', a: at(cur.gear, pos), b: at(ref?.gear, pos), f: (v: number) => String(Math.round(v)) },
  ];
  const d = at(delta, pos);
  const near = marks?.corners.find((c) => Math.abs(c.f - pos / n) * length < 70);
  let lastLabel = -99;
  const labels = (marks?.corners ?? []).filter((c) => { const x = L + c.f * W; if (x - lastLabel < 16) return false; lastLabel = x; return true; });
  const move = (i: number | null) => { setHover(i); onCursor?.(i === null ? null : i / n); };
  return (
    <Panel w={w} h={h} hideHeader={hideHeader} label="Telemetria contra a referência" title={title} right={
      <span className="chart-key inline"><span><i style={{ background: '#fff' }} />{options?.previous ? 'Anterior' : lap ? 'Atual' : 'Volta ' + cur.lap}</span>
        {ref && <span><i style={{ background: C.blue }} />{lap?.refLabel ?? 'Melhor'} (V{ref.lap})</span>}</span>}>
      <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>
        <div ref={box} className="compare-plot" tabIndex={0} aria-label="Gráfico da volta. Setas para mover o cursor."
          onKeyDown={(e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); move(Math.max(0, Math.min(n, pos + (e.key === 'ArrowLeft' ? -4 : 4)))); } if (e.key === 'Escape') move(null); }}
          onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); const f = ((e.clientX - r.left) * (size.w / r.width) - L) / W; move(f >= 0 && f <= 1 ? Math.round(f * n) : null); }}
          onPointerLeave={() => move(null)}>
          {size.w > 80 && size.h > 60 && <svg width={size.w} height={size.h} style={{ display: 'block' }} aria-hidden="true">
            {marks && marks.s2 > 0 && <><rect x={L + marks.s2 * W} y={T} width={(marks.s3 - marks.s2) * W} height={H} fill="#fff" fillOpacity=".025" />
              {[0, marks.s2, marks.s3].map((f, i) => <text key={i} x={L + f * W + 5} y={size.h - 5} className="tick sector-tick">S{i + 1}</text>)}</>}
            {labels.map((c) => <g key={c.n}><line x1={L + c.f * W} x2={L + c.f * W} y1={T} y2={T + H} stroke={C.line2} />
              <text x={L + c.f * W} y={T - 7} textAnchor="middle" className="tick" fill={near?.n === c.n ? '#fff' : undefined}>{c.n}</text></g>)}
            {rows.map((r) => <g key={r.k}>
              <line x1={L} x2={L + W} y1={r.y + r.h} y2={r.y + r.h} stroke={C.line} />
              {r.ticks.map((t) => { const y = r.y + r.h - ((t - r.lo) / (r.hi - r.lo)) * r.h; return <text key={t} x={L - 7} y={Math.max(r.y + 9, Math.min(r.y + r.h, y + 4))} textAnchor="end" className="tick">{r.f(t)}</text>; })}
              {r.k === 'delta' ? <g transform={`translate(${L} ${r.y})`}><DeltaTrace w={W} h={r.h} delta={delta} scale={scale} /></g> : <>
                {ref && <path d={path(ref[r.k], r)} fill="none" stroke={C.blue} strokeWidth="1.75" strokeLinejoin="round" />}
                <path d={path(cur[r.k], r)} fill="none" stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
              </>}
              <text x={L + 6} y={r.y + 12} className="band-label">{r.l}</text>
            </g>)}
            <line x1={px(pos)} x2={px(pos)} y1={T - 2} y2={T + H} stroke={C.red} strokeWidth="1.5" />
            <path d={`M${px(pos) - 5} ${T - 6}h10l-5 6Z`} fill={C.red} />
          </svg>}
        </div>
        {w >= 560 && (
          <div className="compare-read">
            <small>{live ? 'No carro' : hover === null ? 'Fim da volta' : 'No cursor'}</small>
            <strong>{near ? near.name ?? `Curva ${near.n}` : `${((pos / n) * length / 1000).toFixed(2)} km`}</strong>
            {d !== null && <b style={{ color: d < 0 ? C.green : C.bad }}>{d < 0 ? '−' : '+'}{Math.abs(d).toFixed(3)}</b>}
            {read.map((r) => (
              <div key={r.l}><span>{r.l}</span><em>{r.a === null ? '—' : r.f(r.a)}</em><i>{r.b === null ? '' : r.f(r.b)}</i></div>
            ))}
          </div>
        )}
      </div>
    </Panel>
  );
}

// ---------- Análise por curva ----------
export function WCorners({ w, h, hideHeader }: WidgetProps) {
  const corners = useStore((s) => s.heavy?.corners ?? EMPTY);
  const prevLap = useStore((s) => s.heavy?.previous?.lap);
  const units = useUnits();
  const total = corners.reduce((a, c) => a + (c.deltaMs ?? 0), 0);
  // em pouco espaço ficam só a curva, a velocidade mínima e o tempo perdido
  const roomy = w >= 480;
  const cols = roomy ? 'minmax(0,1.6fr) 44px 76px 92px 64px 92px' : 'minmax(0,1fr) 72px 60px';
  const BC = { sub: C.blue, sobre: C.amber, neutro: C.muted };
  const BL = { sub: 'Subviragem', sobre: 'Sobreviragem', neutro: 'Neutro' };
  return (
    <Panel w={w} h={h} title={`ANÁLISE POR CURVA · ${prevLap ? `V${prevLap}` : '—'} VS MELHOR`} right={corners.length ? `Perda total ${sign(total / 1000)} s` : ''} hideHeader={hideHeader}>
      {corners.length === 0 ? <Empty>As curvas aparecem depois de duas voltas completas.</Empty> : (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '4px 12px 0', minHeight: 0, overflow: 'hidden' }}>
          <div style={{ display: 'grid', gridTemplateColumns: cols, gap: 8, height: 28, flex: 'none', alignItems: 'center', fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap', color: C.muted, borderBottom: `1px solid ${C.line}` }}>
            <span>CURVA</span>{roomy && <span>MUD.</span>}<span>VEL. MÍN.</span>{roomy && <span>TRAVAGEM</span>}<span style={{ textAlign: 'right' }}>TEMPO</span>{roomy && <span style={{ textAlign: 'right' }}>BALANÇO</span>}
          </div>
          {corners.slice(0, Math.max(1, Math.floor((h - 100) / 30))).map((c) => {
            const bd = c.brakeDist !== null && c.refBrakeDist !== null ? c.brakeDist - c.refBrakeDist : null;
            return (
              <div key={c.n} style={{ display: 'grid', gridTemplateColumns: cols, gap: 8, flex: 1, maxHeight: 36, minHeight: 26, alignItems: 'center', borderBottom: `1px solid ${C.line2}`, ...mono, fontSize: 13, whiteSpace: 'nowrap' }}>
                <span style={{ fontFamily: 'var(--sans)', fontSize: 14, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis' }}><b className="turn">{c.n}</b>{c.name}</span>
                {roomy && <span>{c.gear}</span>}
                <span>{units.speed(c.minSpeed)} <span style={{ color: C.blue }}>{c.refMinSpeed !== null ? units.speed(c.refMinSpeed) : ''}</span></span>
                {roomy && <span>{c.brakeDist === null ? 'pé no fundo' : `${c.brakeDist} m`} <span style={{ color: bd !== null && bd > 0 ? C.amber : C.muted }}>{bd === null || c.brakeDist === null ? '' : sign(bd, 0)}</span></span>}
                <span style={{ textAlign: 'right', fontWeight: 700, color: c.deltaMs === null ? C.muted : c.deltaMs > 0 ? C.bad : C.green }}>{c.deltaMs === null ? '—' : sign(c.deltaMs / 1000)}</span>
                {roomy && <span style={{ textAlign: 'right', fontFamily: 'var(--sans)', fontSize: 13, fontWeight: 700, color: BC[c.balance] }}>{BL[c.balance]}</span>}
              </div>
            );
          })}
        </div>
      )}
      <div style={{ flex: 'none', padding: '6px 12px 8px', fontSize: 12, color: C.muted }}>Branco: última volta · azul: referência.{roomy && ' Travagem: metros antes do ápice. Calculado pela app.'}</div>
    </Panel>
  );
}

/** Até seis voltas inteiras e igualmente espaçadas; sem divisão certa, só a primeira e a última. */
function lapTicks(a: number, b: number): string[] {
  const n = [5, 4, 3, 2].find((k) => (b - a) % k === 0) ?? 1;
  return Array.from({ length: n + 1 }, (_, i) => `V${a + ((b - a) * i) / n}`);
}

// ---------- Ritmo e degradação ----------
function slope(pts: [number, number][]): number | null {
  if (pts.length < 2) return null;
  const n = pts.length;
  const mx = pts.reduce((a, p) => a + p[0], 0) / n;
  const my = pts.reduce((a, p) => a + p[1], 0) / n;
  let num = 0, den = 0;
  for (const [x, y] of pts) { num += (x - mx) * (y - my); den += (x - mx) ** 2; }
  return den ? num / den : null;
}

export function WPace({ w, h, options, hideHeader }: WidgetProps) {
  const laps = useStore((s) => s.snap?.laps ?? EMPTY);
  const stints = useStore((s) => s.snap?.stints ?? EMPTY);
  const fuelPerLap = useStore((s) => s.snap?.car?.fuelPerLap ?? null);
  const rival = null as null | { code: string; color: string; laps: { n: number; timeMs: number }[] };
  const whole = options?.variante === 'Corrida inteira';
  const stint = stints[stints.length - 1];
  const from = whole || !stint ? 1 : stint.startLap;
  const raw = laps.filter((l) => l.n >= from && l.valid && !l.pit).map((l) => [l.n, l.timeMs / 1000] as [number, number]);
  const invalid = laps.filter((l) => l.n >= from && !l.valid).map((l) => [l.n, l.timeMs / 1000] as [number, number]);
  const k = (fuelPerLap ?? 1.5) * 0.036;
  const corr = raw.map(([n, t]) => [n, t + k * (n - from)] as [number, number]);
  const deg = slope(corr);
  const rv = rival ? rival.laps.filter((l) => l.n >= from).map((l) => [l.n, l.timeMs / 1000] as [number, number]) : [];
  const all = [...raw, ...rv, ...corr];
  const lastLap = Math.max(from + 1, ...laps.map((l) => l.n));
  const ys = all.map((p) => p[1]);
  const y0 = ys.length ? Math.floor((Math.min(...ys) - 0.3) * 5) / 5 : 0;
  const y1 = ys.length ? Math.ceil((Math.max(...ys) + 0.3) * 5) / 5 : 1;
  const yl = [0, 1, 2, 3, 4].map((i) => formatLap((y1 - ((y1 - y0) * i) / 4) * 1000).replace(/(\.\d)\d\d$/, '$1'));
  const xs = lapTicks(from, lastLap);
  const dot = (p: [number, number], c: string) => ({ x: ((p[0] - from) / Math.max(1, lastLap - from)) * 1000 - 6, y: 300 - ((p[1] - y0) / (y1 - y0)) * 300 - 5, w: 12, h: 10, c, dot: true });
  const avg = (a: [number, number][]) => (a.length ? a.slice(-5).reduce((s, p) => s + p[1], 0) / Math.min(5, a.length) : null);
  const series: Series[] = [{ maxStep: 1, pts: raw, color: C.text, width: 1.5 }, { maxStep: 1, pts: corr, color: C.blue, width: 2 }];
  if (rv.length) series.push({ pts: rv, color: rival!.color, width: 1.5, dash: '5 4' });
  const myAvg = avg(raw);
  const rvAvg = avg(rv);
  return (
    <ChartPanel w={w} h={h} hideHeader={hideHeader} title="RITMO DO STINT · DEGRADAÇÃO" meta={raw.length ? `V${from}–V${lastLap}` : ''}
      legend={[{ l: 'Tempo real', c: C.text }, { l: 'Corrigido (combustível)', c: C.blue }, ...(rival ? [{ l: rival.code, c: rival.color }] : []), { l: 'Volta inválida', c: C.bad }]}
      yl={yl} xl={xs} x0={from} x1={lastLap} y0={y0} y1={y1} series={series}
      bands={[...raw.map((p) => dot(p, C.text)), ...invalid.filter((p) => p[1] >= y0 && p[1] <= y1).map((p) => dot(p, C.bad))]}
      side={{ width: 190, cols: '1fr 1fr', head: ['', ''], rows: [
        [{ t: 'Degradação', label: true }, { t: deg === null ? '—' : `${sign(deg)} s/v`, c: C.amber, bold: true }],
        [{ t: 'Média 5 v.', label: true }, { t: myAvg ? formatLap(myAvg * 1000) : '—' }],
        [{ t: rival ? `${rival.code} 5 v.` : 'Rival', label: true }, { t: rvAvg ? formatLap(rvAvg * 1000) : '—', c: rival?.color }],
        [{ t: 'Combustível', label: true }, { t: `−${k.toFixed(3)} s/v` }],
      ] }}
      empty={raw.length < 2 ? 'O ritmo aparece depois de duas voltas válidas neste stint.' : undefined}
      note={`Correção: ${(fuelPerLap ?? 1.5).toFixed(2)} kg por volta × 0.036 s por kg. A subida da linha azul é o desgaste real.`}
      fmt={(v) => formatLap(v * 1000)} xfmt={(x) => `Volta ${x}`}
      ariaLabel="Tempos de volta do stint, corrigidos pelo combustível" />
  );
}

// ---------- Gaps ----------
export function WGaps({ w, h, options, hideHeader }: WidgetProps) {
  const hist = useStore((s) => s.heavy?.gapHistory ?? EMPTY);
  const lap = useStore((s) => s.snap?.lap);
  const session = useStore((s) => s.snap?.session);
  const laps = useStore((s) => s.snap?.laps ?? EMPTY);
  const aheadOnly = options?.variante === 'Só carro da frente';
  const pts = (k: 'ahead' | 'behind') => hist.filter((g) => g[k] !== null).map((g) => [g.lap, g[k]! / 1000] as [number, number]);
  const a = pts('ahead');
  const b = aheadOnly ? [] : pts('behind');
  const maxY = Math.max(2, ...a.map((p) => p[1]), ...b.map((p) => p[1]));
  const y1 = Math.ceil(maxY / 1.5) * 1.5;
  const x0 = hist[0]?.lap ?? 1;
  const x1 = Math.max(x0 + 1, hist[hist.length - 1]?.lap ?? 2);
  const trend = (arr: [number, number][]) => slope(arr.slice(-5));
  const ta = trend(a);
  const tb = trend(b);
  const pits = laps.filter((l) => l.pit).map((l) => l.n);
  const bands = [yBand(0, 1, 0, y1, '#00d85a1a'), ...pits.filter((n) => n >= x0 && n <= x1).map((n) => ({ x: ((n - x0) / (x1 - x0)) * 1000, y: 0, w: 2, h: 300, c: C.muted }))];
  const catchLap = ta !== null && ta < -0.02 && lap?.gapAheadMs ? Math.ceil((lap.gapAheadMs / 1000) / -ta) + (lap.num ?? 0) : null;
  const ca = lap?.colorAhead ?? '#ff8000';
  const cb = lap?.colorBehind ?? '#e8002d';
  return (
    <ChartPanel w={w} h={h} hideHeader={hideHeader} title={`GAPS · ${session?.kind === 'corrida' ? 'CORRIDA' : 'SESSÃO'}`} meta={session?.totalLaps ? `Volta ${lap?.num ?? 0} / ${session.totalLaps}` : `Volta ${lap?.num ?? 0}`}
      legend={[{ l: `Atrás do ${lap?.codeAhead ?? '—'}`, c: ca }, ...(aheadOnly ? [] : [{ l: `À frente do ${lap?.codeBehind ?? '—'}`, c: cb }]), { l: 'Zona de DRS (< 1 s)', c: '#00d85a55' }]}
      yl={[0, 1, 2, 3, 4].map((i) => (i === 4 ? '0 s' : i === 0 ? `${y1} s` : String(+(y1 - (y1 * i) / 4).toFixed(1))))}
      xl={lapTicks(x0, x1)}
      x0={x0} x1={x1} y0={0} y1={y1}
      series={[{ maxStep: 1, pts: a, color: ca }, { maxStep: 1, pts: b, color: cb }]} bands={bands}
      side={{ width: 170, cols: '1fr 1fr', head: ['', ''], rows: [
        [{ t: `${lap?.codeAhead ?? '—'} (P${(lap?.position ?? 1) - 1})`, label: true }, { t: lap?.gapAheadMs !== null && lap?.gapAheadMs !== undefined ? `+${(lap.gapAheadMs / 1000).toFixed(1)} s` : '—', c: ca, bold: true }],
        [{ t: 'Tendência', label: true }, { t: ta === null ? '—' : `${sign(ta, 2)}/v`, c: ta !== null && ta < 0 ? C.green : C.amber }],
        ...(aheadOnly ? [] : [
          [{ t: `${lap?.codeBehind ?? '—'} (P${(lap?.position ?? 0) + 1})`, label: true }, { t: lap?.gapBehindMs !== null && lap?.gapBehindMs !== undefined ? `−${(lap.gapBehindMs / 1000).toFixed(1)} s` : '—', c: cb, bold: true }],
          [{ t: 'Tendência', label: true }, { t: tb === null ? '—' : `${sign(tb, 2)}/v`, c: tb !== null && tb < 0 ? C.amber : C.green }],
        ] as SideCell[][]),
      ] }}
      empty={hist.length < 2 ? 'Os gaps aparecem depois de duas voltas.' : undefined}
      note={catchLap && session?.totalLaps && catchLap <= session.totalLaps ? `A este ritmo apanhas o ${lap?.codeAhead} na volta ${catchLap}.` : pits.length ? `Linhas verticais: as tuas paragens (V${pits.join(', V')}).` : 'Tendência: média das últimas 5 voltas.'}
      fmt={(v) => `${v.toFixed(2)} s`} xfmt={(x) => `Volta ${x}`}
      ariaLabel="Distância em segundos para o carro da frente e o de trás em cada volta" />
  );
}
