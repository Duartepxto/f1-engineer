import { Sectors } from '../components/Sectors';
// Widgets de tempo e volta: tempos, delta, relógio, telemetria vs referência, curvas, ritmo e gaps.
import { useState, type MouseEvent } from 'react';
import { useStore, useUnits, EMPTY } from '../store';
import { formatLap, compound } from '../../shared/f1';
import { Panel, Empty, ChartPanel, C, mono, kmLabels, yBand, type WidgetProps, type Series } from '../components/common';
import type { LapState, ComparisonTrace } from '../../shared/types';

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
    <Panel w={w} h={h} style={{ containerType: "size" }} title="TEMPOS DE VOLTA" right={best ? `MELHOR ${formatLap(best)}${lap.bestLapNum ? ` · V${lap.bestLapNum}` : ''}` : 'SEM VOLTA VÁLIDA'} hideHeader={hideHeader}>
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', padding: large ? "5px 12px" : "12px 14px 10px" }}>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <span className="lbl12">VOLTA {lap.num} · EM CURSO</span>
          <span style={{ ...mono, fontSize: 'clamp(23px, 9cqw, 40px)', fontWeight: 500, lineHeight: 1.1 }}>{formatLap(lap.currentMs) === '—' ? '0.000' : formatLap(lap.currentMs)}</span>
        </div>
        <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '.1em', color: lap.invalid ? C.bad : C.green, border: `1px solid ${lap.invalid ? C.bad : C.green}`, padding: '3px 8px', marginBottom: 6 }}>{lap.invalid ? 'INVÁLIDA' : 'VÁLIDA'}</span>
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
                <span style={{ display: narrow ? 'none' : undefined, width: 76, textAlign: 'right', fontFamily: 'var(--sans)', fontSize: 12, fontWeight: 700, color: !l.valid ? C.bad : isBest ? C.green : C.muted }}>{!l.valid ? 'LIMITES' : isBest ? 'MELHOR' : l.pit ? 'BOX' : 'VÁLIDA'}</span>
              </div>
            );
          })}
        </div>
      )}
    </Panel>
  );
}

// ---------- Delta ----------
export function WDelta({ w, h, options, hideHeader }: WidgetProps) {
  const lap = useStore((s) => s.snap?.lap);
  const numberOnly = options?.variante === 'Só número';
  const d = lap?.deltaMs ?? null;
  const ds = d === null ? null : d / 1000;
  const fast = ds !== null && ds < 0;
  const pct = ds === null ? 0 : Math.min(1, Math.abs(ds)) * 50;
  const col = ds === null || ds === 0 ? C.text : fast ? C.green : C.bad;
  return (
    <Panel w={w} h={h} title="DELTA" right={lap?.refLabel ?? 'REFERÊNCIA'} hideHeader={hideHeader}>
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 16, padding: '0 14px', minHeight: 0 }}>
        <span style={{ flex: 'none', ...mono, fontSize: Math.min(40, h * 0.45, w * 0.085), fontWeight: 700, color: col }} aria-live="off">{ds === null ? '—' : (fast ? '−' : '+') + Math.abs(ds).toFixed(3)}</span>
        {!numberOnly && (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
            <div style={{ height: Math.min(24, h * 0.23), background: C.inner, position: 'relative', borderRadius: 4 }}>
              <div className="delta-fill" style={{ background: fast ? C.green : C.hot, transform: `scaleX(${(fast ? -1 : 1) * pct / 50})` }} />
              <div style={{ position: 'absolute', left: '50%', top: -4, bottom: -4, width: 2, background: C.text }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', ...mono, fontSize: 11, color: C.muted }}><span>−1.0</span><span>−0.5</span><span>0</span><span>+0.5</span><span>+1.0</span></div>
          </div>
        )}
        <div style={{ flex: 'none', marginLeft: numberOnly ? 'auto' : 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
          <span className="lbl">{lap?.refLap ? `VOLTA ${lap.refLap}` : 'A aguardar volta válida'}</span>
          <span style={{ ...mono, fontSize: h < 80 ? 18 : 24, lineHeight: 1.1, fontWeight: 500 }}>{formatLap(lap?.refLapMs)}</span>
        </div>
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
          <span style={{ ...mono, fontSize: Math.min(44, h * 0.38), fontWeight: 500, lineHeight: 1.1 }}>{big}</span>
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
function tracePath(arr: (number | null)[] | undefined, y: (v: number) => number, upto?: number): string {
  if (!arr) return '';
  const n = arr.length - 1;
  let s = '';
  for (let i = 0; i <= n; i++) {
    if (upto !== undefined && i > upto) break;
    const v = arr[i];
    if (v == null || !Number.isFinite(v)) continue;
    s += (arr[i-1] == null || !Number.isFinite(arr[i-1]) ? "M" : "L") + `${((i / n) * 1000).toFixed(1)},${y(v).toFixed(1)} `;
  }
  return s;
}
const at = (arr: (number | null)[] | undefined, i: number) => {
  if (!arr) return null;
  for (let k = Math.min(i, arr.length - 1); k >= 0 && k > i - 6; k--) if (arr[k] !== null && arr[k] !== undefined) return arr[k] as number;
  return null;
};

export function WCompare(props: WidgetProps) {
  const heavy = useStore((s) => s.heavy);
  const lap = useStore((s) => s.snap?.lap);
  const length = useStore((s) => s.snap?.session?.trackLength ?? 5000);
  return <Comparison {...props} cur={heavy?.current ?? null} reference={heavy?.reference ?? null} length={length} lap={lap} />;
}

export function Comparison({ w, h, options, hideHeader, cur, reference: ref, length, lap }: WidgetProps & {
  cur: ComparisonTrace | null; reference: ComparisonTrace | null; length: number;
  lap?: Pick<LapState, 'refLabel' | 'lapFraction'> | null;
}) {
  const units = useUnits();
  const [hover, setHover] = useState<number | null>(null);
  const speedOnly = options?.variante === 'Só velocidade';
  const title = `TELEMETRIA · VOLTA ${cur?.lap ?? '—'}${ref ? ` VS ${lap?.refLabel ?? 'MELHOR'} (V${ref.lap})` : ''}`;
  if (!cur) return <Panel w={w} h={h} title={title} hideHeader={hideHeader}><Empty>Completa uma volta para comparar.</Empty></Panel>;
  const n = cur.speed.length - 1;
  const pos = hover !== null ? hover : Math.round((lap?.lapFraction ?? 0) * n);
  const delta = cur.t.map((t, i) => { const r = ref?.t[i]; return t !== null && r !== null && r !== undefined ? (t - r) / 1000 : null; });
  const maxD = Math.max(0.25, ...delta.map((d) => (d === null ? 0 : Math.abs(d))));
  const dScale = maxD <= 0.5 ? 0.5 : maxD <= 1 ? 1 : maxD <= 2 ? 2 : 5;
  const vMax = Math.max(300, ...[...(ref?.speed ?? []), ...cur.speed].map((v) => v ?? 0));
  const vTop = Math.ceil(vMax / 20) * 20;
  const ys = {
    v: (v: number) => 96 - ((v - 40) / (vTop - 40)) * 92,
    p: (v: number) => 96 - v * 0.92,
    g: (v: number) => 96 - ((v - 1) / 7) * 92,
    d: (v: number) => 50 - (v / dScale) * 46,
  };
  const all = [
    { l: 'Velocidade', k: 'speed' as const, y: ys.v, flex: 17 },
    { l: 'Acelerador', k: 'throttle' as const, y: ys.p, flex: 7 },
    { l: 'Travão', k: 'brake' as const, y: ys.p, flex: 6 },
    { l: 'Mudança', k: 'gear' as const, y: ys.g, flex: 6 },
  ];
  const bands = speedOnly ? all.slice(0, 1) : all;
  const cx = ((pos / n) * 1000).toFixed(1);
  const onMove = (e: MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const f = (e.clientX - r.left - 96) / Math.max(1, r.width - 96);
    setHover(f >= 0 && f <= 1 ? Math.round(f * n) : null);
  };
  const read = [
    { l: units.speedLabel, a: at(cur.speed, pos), b: at(ref?.speed, pos), f: (v: number) => String(units.speed(v)) },
    { l: 'ACEL %', a: at(cur.throttle, pos), b: at(ref?.throttle, pos), f: (v: number) => String(Math.round(v)) },
    { l: 'TRAV %', a: at(cur.brake, pos), b: at(ref?.brake, pos), f: (v: number) => String(Math.round(v)) },
    { l: 'MUD.', a: at(cur.gear, pos), b: at(ref?.gear, pos), f: (v: number) => String(Math.round(v)) },
    { l: 'DELTA', a: at(delta as (number | null)[], pos), b: null, f: (v: number) => (v < 0 ? '−' : '+') + Math.abs(v).toFixed(3) },
  ];
  return (
    <Panel w={w} h={h} hideHeader={hideHeader} label="Telemetria contra a referência" title={title} right={
      <span style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><i style={{ width: 16, height: 2, background: C.text, display: 'inline-block' }} />{options?.previous ? 'ANTERIOR' : lap ? 'ATUAL' : 'SELECIONADA'}</span>
        {ref && <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><i style={{ width: 16, borderTop: '2px dashed ' + C.blue, display: 'inline-block' }} />REFERÊNCIA</span>}
      </span>}>
      <div style={{ flex: 1, display: 'flex', gap: 12, padding: '10px 12px 8px', minHeight: 0 }}>
        <div className="trace-bands" style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }} onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
          {bands.map((b) => (
            <div key={b.k} style={{ flex: b.flex, display: 'flex', minHeight: 0 }}>
              <span style={{ width: 96, flex: 'none', fontSize: 13, fontWeight: 600, color: C.text, alignSelf: 'center' }}>{b.l}</span>
              <svg viewBox="0 0 1000 100" preserveAspectRatio="none" style={{ flex: 1, height: '100%', minWidth: 0, background: C.inner }} aria-hidden="true">
                <line x1={0} y1={50} x2={1000} y2={50} stroke={C.line2} strokeWidth={1} vectorEffect="non-scaling-stroke" />
                {ref && <path d={tracePath(ref[b.k], b.y)} fill="none" stroke={C.blue} strokeWidth={2} strokeDasharray="7 4" vectorEffect="non-scaling-stroke" />}
                <path d={tracePath(cur[b.k], b.y)} fill="none" stroke={C.text} strokeWidth={2.5} vectorEffect="non-scaling-stroke" />
                <line x1={cx} y1={0} x2={cx} y2={100} stroke={C.red} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
              </svg>
            </div>
          ))}
          {!speedOnly && (
            <div style={{ flex: 6, display: 'flex', minHeight: 0 }}>
              <span style={{ width: 96, flex: 'none', fontSize: 13, fontWeight: 600, color: C.text, alignSelf: 'center' }}>Delta ±{dScale}s</span>
              <svg viewBox="0 0 1000 100" preserveAspectRatio="none" style={{ flex: 1, height: '100%', minWidth: 0, background: C.inner }} aria-hidden="true">
                <line x1={0} y1={50} x2={1000} y2={50} stroke={C.line2} strokeWidth={1} vectorEffect="non-scaling-stroke" />
                <path d={tracePath(delta, ys.d)} fill="none" stroke={C.amber} strokeWidth={2} vectorEffect="non-scaling-stroke" />
                <line x1={cx} y1={0} x2={cx} y2={100} stroke={C.red} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
              </svg>
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between', paddingLeft: 96, ...mono, fontSize: 11, color: C.muted }}>
            {kmLabels(length).map((x) => <span key={x}>{x}</span>)}
          </div>
        </div>
        {w >= 560 && (
          <div style={{ width: 180, overflowY: "auto", flex: 'none', display: 'flex', flexDirection: 'column', gap: 2, borderLeft: `1px solid ${C.line}`, paddingLeft: 12 }}>
            <span className="lbl">{hover !== null ? 'NO CURSOR' : options?.previous ? 'FIM DA VOLTA' : lap ? 'NO CARRO' : 'INÍCIO'}</span>
            <span style={{ ...mono, fontSize: 20, fontWeight: 500, marginBottom: 6 }}>{((pos / n) * length / 1000).toFixed(2)} km</span>
            {read.map((r) => (
              <div key={r.l} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', height: 26, borderBottom: `1px solid ${C.line2}` }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: C.muted }}>{r.l}</span>
                <span style={{ ...mono, fontSize: 14 }}><b style={{ fontWeight: 500 }}>{r.a === null ? '—' : r.f(r.a)}</b> <span style={{ color: C.blue }}>{r.b === null ? '' : r.f(r.b)}</span></span>
              </div>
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
  const cols = 'minmax(0,1.6fr) 44px minmax(0,1fr) minmax(0,1fr) 70px 96px';
  const BC = { sub: C.blue, sobre: C.amber, neutro: C.muted };
  const BL = { sub: 'Subviragem', sobre: 'Sobreviragem', neutro: 'Neutro' };
  return (
    <Panel w={w} h={h} title={`ANÁLISE POR CURVA · ${prevLap ? `V${prevLap}` : '—'} VS MELHOR`} right={corners.length ? `PERDA TOTAL ${sign(total / 1000)} s` : ''} hideHeader={hideHeader}>
      {corners.length === 0 ? <Empty>As curvas aparecem depois de duas voltas completas.</Empty> : (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '4px 12px 0', minHeight: 0, overflow: 'hidden' }}>
          <div style={{ display: 'grid', gridTemplateColumns: cols, gap: 8, height: 28, flex: 'none', alignItems: 'center', fontSize: 11, fontWeight: 700, letterSpacing: '.1em', color: C.muted, borderBottom: `1px solid ${C.line}` }}>
            <span>CURVA</span><span>MUD.</span><span>VEL. MÍN.</span><span>TRAVAGEM</span><span style={{ textAlign: 'right' }}>TEMPO</span><span style={{ textAlign: 'right' }}>BALANÇO</span>
          </div>
          {corners.slice(0, Math.max(1, Math.floor((h - 100) / 30))).map((c) => {
            const bd = c.brakeDist !== null && c.refBrakeDist !== null ? c.brakeDist - c.refBrakeDist : null;
            return (
              <div key={c.n} style={{ display: 'grid', gridTemplateColumns: cols, gap: 8, flex: 1, maxHeight: 36, minHeight: 26, alignItems: 'center', borderBottom: `1px solid ${C.line2}`, ...mono, fontSize: 13 }}>
                <span style={{ fontFamily: 'var(--sans)', fontSize: 14, fontWeight: 600 }}>{c.name} <span style={{ color: C.muted, fontSize: 11 }}>{(c.apexDist / 1000).toFixed(2)} km</span></span>
                <span>{c.gear}</span>
                <span>{units.speed(c.minSpeed)} <span style={{ color: C.blue }}>{c.refMinSpeed !== null ? units.speed(c.refMinSpeed) : ''}</span></span>
                <span>{c.brakeDist === null ? 'pé no fundo' : `${c.brakeDist} m`} <span style={{ color: bd !== null && bd > 0 ? C.amber : C.muted }}>{bd === null || c.brakeDist === null ? '' : sign(bd, 0)}</span></span>
                <span style={{ textAlign: 'right', fontWeight: 700, color: c.deltaMs === null ? C.muted : c.deltaMs > 0 ? C.bad : C.green }}>{c.deltaMs === null ? '—' : sign(c.deltaMs / 1000)}</span>
                <span style={{ textAlign: 'right', fontFamily: 'var(--sans)', fontSize: 13, fontWeight: 700, color: BC[c.balance] }}>{BL[c.balance]}</span>
              </div>
            );
          })}
        </div>
      )}
      <div style={{ flex: 'none', padding: '6px 12px 8px', fontSize: 12, color: C.muted }}>Branco: última volta · azul: referência. Travagem: metros antes do ápice. Calculado pela app.</div>
    </Panel>
  );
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
  const xs = [0, 1, 2, 3, 4, 5].map((i) => `V${Math.round(from + ((lastLap - from) * i) / 5)}`);
  const dot = (p: [number, number], c: string) => ({ x: ((p[0] - from) / Math.max(1, lastLap - from)) * 1000 - 6, y: 300 - ((p[1] - y0) / (y1 - y0)) * 300 - 5, w: 12, h: 10, c });
  const avg = (a: [number, number][]) => (a.length ? a.slice(-5).reduce((s, p) => s + p[1], 0) / Math.min(5, a.length) : null);
  const series: Series[] = [{ maxStep: 1, pts: raw, color: C.text, width: 1 }, { maxStep: 1, pts: corr, color: C.blue, width: 2 }];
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
  const bands = [yBand(0, 1, 0, y1, '#00d85a14'), ...pits.filter((n) => n >= x0 && n <= x1).map((n) => ({ x: ((n - x0) / (x1 - x0)) * 1000, y: 0, w: 2, h: 300, c: C.muted }))];
  const catchLap = ta !== null && ta < -0.02 && lap?.gapAheadMs ? Math.ceil((lap.gapAheadMs / 1000) / -ta) + (lap.num ?? 0) : null;
  const ca = lap?.colorAhead ?? '#ff8000';
  const cb = lap?.colorBehind ?? '#e8002d';
  return (
    <ChartPanel w={w} h={h} hideHeader={hideHeader} title={`GAPS · ${session?.kind === 'corrida' ? 'CORRIDA' : 'SESSÃO'}`} meta={session?.totalLaps ? `VOLTA ${lap?.num ?? 0} / ${session.totalLaps}` : `VOLTA ${lap?.num ?? 0}`}
      legend={[{ l: `Atrás do ${lap?.codeAhead ?? '—'}`, c: ca }, ...(aheadOnly ? [] : [{ l: `À frente do ${lap?.codeBehind ?? '—'}`, c: cb }]), { l: 'Zona de DRS (< 1 s)', c: '#00d85a55' }]}
      yl={[0, 1, 2, 3, 4].map((i) => (i === 4 ? '0 s' : i === 0 ? `${y1} s` : String(+(y1 - (y1 * i) / 4).toFixed(1))))}
      xl={[0, 1, 2, 3, 4].map((i) => `V${Math.round(x0 + ((x1 - x0) * i) / 4)}`)}
      x0={x0} x1={x1} y0={0} y1={y1}
      series={[{ maxStep: 1, pts: a, color: ca }, { maxStep: 1, pts: b, color: cb }]} bands={bands}
      side={{ width: 170, cols: '1fr 1fr', head: ['', ''], rows: [
        [{ t: `${lap?.codeAhead ?? '—'} (P${(lap?.position ?? 1) - 1})`, label: true }, { t: lap?.gapAheadMs !== null && lap?.gapAheadMs !== undefined ? `+${(lap.gapAheadMs / 1000).toFixed(1)} s` : '—', c: ca, bold: true }],
        [{ t: 'Tendência', label: true }, { t: ta === null ? '—' : `${sign(ta, 2)}/v`, c: ta !== null && ta < 0 ? C.green : C.amber }],
        ...(aheadOnly ? [] : [
          [{ t: `${lap?.codeBehind ?? '—'} (P${(lap?.position ?? 0) + 1})`, label: true }, { t: lap?.gapBehindMs !== null && lap?.gapBehindMs !== undefined ? `−${(lap.gapBehindMs / 1000).toFixed(1)} s` : '—', c: cb, bold: true }],
          [{ t: 'Tendência', label: true }, { t: tb === null ? '—' : `${sign(tb, 2)}/v`, c: tb !== null && tb < 0 ? C.amber : C.green }],
        ] as { t: string; c?: string; bold?: boolean; label?: boolean }[][]),
      ] }}
      empty={hist.length < 2 ? 'Os gaps aparecem depois de duas voltas.' : undefined}
      note={catchLap && session?.totalLaps && catchLap <= session.totalLaps ? `A este ritmo apanhas o ${lap?.codeAhead} na volta ${catchLap}.` : pits.length ? `Linhas verticais: as tuas paragens (V${pits.join(', V')}).` : 'Tendência: média das últimas 5 voltas.'}
      ariaLabel="Distância em segundos para o carro da frente e o de trás em cada volta" />
  );
}
