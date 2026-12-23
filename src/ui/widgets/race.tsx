// Widgets de corrida: classificação, mostrador, mapa, estratégia, rádio, meteorologia.
import { useState, useEffect, useRef, useLayoutEffect } from 'react';
import { driverState } from '../classification';
import { Sectors } from '../components/Sectors';
import { TrackView, MS_COLOR, type MapCar } from '../components/TrackView';
import { Tyre } from '../components/Tyre';
import { useSize } from '../components/useSize';
import { useStore, useUnits, EMPTY } from '../store';
import { compound, formatLap, WEATHER, ERS_MODE, FUEL_MIX } from '../../shared/f1';
import { Panel, Empty, C, mono, type WidgetProps } from '../components/common';
import { MINI_COUNT, type CarRow, type LapState } from '../../shared/types';

const fmtGap = (ms: number | null) => (ms === null ? '—' : `+${(ms / 1000).toFixed(3)}`);

// ---------- Classificação ----------
/** Quem ganhou ou perdeu lugares nos últimos segundos. */
function useMoves(rows: CarRow[]) {
  const last = useRef(new Map<number, number>());
  const [moves, setMoves] = useState<Record<number, { d: number; at: number }>>({});
  const order = rows.map((r) => `${r.idx}:${r.pos}`).join();
  useEffect(() => {
    const now = Date.now();
    const next: typeof moves = {};
    for (const r of rows) {
      const old = last.current.get(r.idx);
      if (old !== undefined && old !== r.pos) next[r.idx] = { d: old - r.pos, at: now };
    }
    last.current = new Map(rows.map((r) => [r.idx, r.pos]));
    if (!Object.keys(next).length) return;
    setMoves((m) => ({ ...m, ...next }));
    const t = setTimeout(() => setMoves((m) => Object.fromEntries(Object.entries(m).filter(([, v]) => Date.now() - v.at < 3900))), 4000);
    return () => clearTimeout(t);
  }, [order]); // eslint-disable-line react-hooks/exhaustive-deps
  return moves;
}

export function WTower({ w, h, options, hideHeader }: WidgetProps) {
  const tower = useStore((s) => s.snap?.tower ?? EMPTY) as CarRow[];
  const lap = useStore((s) => s.snap?.lap);
  const session = useStore((s) => s.snap?.session);
  const quali = session?.kind !== 'corrida';
  const compact = w < 410;
  let rows = tower;
  if (options?.variante === 'Só à minha volta (±3)') {
    const me = tower.findIndex((r) => r.isPlayer);
    rows = tower.slice(Math.max(0, me - 3), me + 4);
  }
  const phase = ['SESSÃO','P1','P2','P3','P','Q1','Q2','Q3','QUALIFYING','QUALIFYING',
    'SQ1','SQ2','SQ3','SQ','SQ','RACE','RACE','RACE','TIME TRIAL'][session?.type ?? 0];
  const moves = useMoves(tower);
  const fastest = tower.reduce<CarRow | null>((m, r) => (r.bestLapMs && (!m?.bestLapMs || r.bestLapMs < m.bestLapMs) ? r : m), null);
  const order = rows.map(r => r.idx).join(',');
  const list = useRef<HTMLDivElement>(null);
  const positions = useRef(new Map<string, number>());
  const animate = useStore(s => s.settings?.appearance.animations);
  useLayoutEffect(() => {
    const next = new Map<string, number>();
    list.current?.querySelectorAll<HTMLElement>('[data-driver]').forEach((el, index) => {
      const id = el.dataset.driver!;
      next.set(id, index);
      const old = positions.current.get(id);
      if (animate !== false && old !== undefined && old !== index && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        el.animate([{ transform: `translateY(${(old - index) * el.offsetHeight}px)`, zIndex: 1 }, { transform: 'none', zIndex: 1 }], { duration: 550, easing: 'cubic-bezier(.2,.8,.2,1)' });
      }
    });
    positions.current = next;
  }, [order, animate]);
  const rh = rows.length ? Math.max(22, Math.floor((h - (hideHeader ? 0 : 46) - 24) / Math.max(rows.length, 10))) : 30;
  return (
    <section className="w tower" style={{ width: w, height: h }} aria-label="Classificação">
      {!hideHeader && <header className="tower-head">
        <img src="./brand/f1e-mark.svg" alt="" /><strong>{phase}</strong>
        <span>{session?.totalLaps && !quali ? <>LAP <b>{lap?.num ?? 0}</b> / {session.totalLaps}</> : session?.trackShort}</span>
      </header>}
      <div ref={list} className="timing-tower" data-compact={compact}>
        <div className="tower-row tower-labels">
          <span /><span>Piloto</span><span title="Paragens nas boxes">Box</span>
          <span>{quali ? 'Melhor' : tower[0]?.points != null ? 'Pontos' : 'Intervalo'}</span>
          {!compact && <span>{quali ? 'Dif.' : 'Líder'}</span>}
          <span>Pneu</span>
        </div>
        {!rows.length && <Empty>À espera da classificação.</Empty>}
        {rows.map(r => {
          const { code: tag, label } = driverState(r);
          const move = moves[r.idx];
          const out = ['dnf', 'dsq', 'nc', 'ret'].includes(r.status);
          return <div key={r.idx} className="tower-row" data-driver={r.idx} data-player={r.isPlayer} data-out={out} data-move={move ? (move.d > 0 ? 'up' : 'down') : undefined} style={{ height: rh }}>
            <i>{r.pos}</i>
            <strong title={`${r.name} · ${r.team}`}><u style={{ background: r.color }} />{r.code}
              {move && <em aria-label={move.d > 0 ? `Ganhou ${move.d}` : `Perdeu ${-move.d}`}>{move.d > 0 ? '▲' : '▼'}</em>}
              {fastest?.idx === r.idx && <svg className="fastest" width="16" height="16" viewBox="0 0 16 16" role="img" aria-label="Volta mais rápida"><rect width="16" height="16" fill="#b14cff" /><circle cx="8" cy="9" r="4.4" fill="none" stroke="#fff" strokeWidth="1.6" /><path d="M8 9V6.4M6.4 2.6h3.2" stroke="#fff" strokeWidth="1.6" /></svg>}
            </strong>
            <span title={label + ' · Paragens: ' + r.numPitStops}>{tag ? <b className="pit-tag">{tag}</b> : r.numPitStops}</span>
            <span>{quali ? formatLap(r.bestLapMs) : r.points != null ? r.points + ' pts' : r.intervalMs == null ? '—' : r.pos === 1 ? 'Líder' : fmtGap(r.intervalMs)}</span>
            {!compact && <span>{r.pos === 1 ? '—' : fmtGap(r.gapLeaderMs)}</span>}
            {!r.compound ? <span>—</span> : <span><Tyre visual={r.compound} size={Math.min(20, rh - 5)} />{r.tyreAge}</span>}
          </div>;
        })}
      </div>
    </section>
  );
}

// ---------- Mostrador ----------
/** Arco de círculo entre dois ângulos (graus, 0 = topo, sentido dos ponteiros). */
function arc(cx: number, cy: number, r: number, a: number, b: number): string {
  const p = (d: number) => [cx + r * Math.sin((d * Math.PI) / 180), cy - r * Math.cos((d * Math.PI) / 180)];
  const [x0, y0] = p(a), [x1, y1] = p(b);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${Math.abs(b - a) > 180 ? 1 : 0} ${b > a ? 1 : 0} ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

export function WDash({ w, h, options, hideHeader }: WidgetProps) {
  const car = useStore((s) => s.snap?.car);
  const units = useUnits();
  const minimal = options?.variante === 'Minimal';
  if (!car) return <Panel w={w} h={h} title="MOSTRADOR" hideHeader={hideHeader}><Empty>À espera da telemetria do carro.</Empty></Panel>;
  const lit = Math.round((car.revPct / 100) * 15);
  const gear = car.gear === 0 ? 'N' : car.gear < 0 ? 'R' : String(car.gear);
  const speedMax = 360;
  const v = Math.min(1, car.speed / speedMax);
  const cells = [
    { l: 'ERS', v: ERS_MODE[car.ersMode] ?? '—' },
    { l: 'Bias', v: `${car.brakeBias}%` },
    { l: 'Mistura', v: FUEL_MIX[car.fuelMix] ?? '—' },
    { l: 'Bateria', v: `${Math.round(car.ersPct)}%`, c: car.ersPct < 25 ? C.amber : undefined },
    { l: 'Combustível', v: `${car.fuelLapsMargin >= 0 ? '+' : '−'}${Math.abs(car.fuelLapsMargin).toFixed(1)} v`, c: car.fuelLapsMargin >= 0 ? C.green : C.bad },
  ].slice(0, w >= 460 ? 5 : 3);
  return (
    <Panel w={w} h={h} title="MOSTRADOR" right={`${car.rpm} rpm`} hideHeader={hideHeader}>
      {!minimal && (
        <div className="rev-lights" data-full={car.revPct >= 97} aria-hidden="true">
          {Array.from({ length: 15 }, (_, i) => <i key={i} style={i < lit ? { background: i < 5 ? C.green : i < 10 ? C.hot : C.blue, boxShadow: `0 0 10px ${i < 5 ? C.green : i < 10 ? C.hot : C.blue}` } : undefined} />)}
        </div>
      )}
      <svg viewBox="0 0 300 232" style={{ flex: 1, minHeight: 0, width: '100%' }} role="img" aria-label={`${units.speed(car.speed)} ${units.speedLabel}, mudança ${gear}`}>
        <g fill="none" strokeWidth="14">
          <path d={arc(150, 126, 108, -130, 130)} stroke={C.line} />
          <path d={arc(150, 126, 108, -130, -130 + Math.max(0.5, 260 * v))} stroke="#fff" />
        </g>
        {[0, 60, 120, 180, 240, 300, 360].map((s) => {
          const a = ((-130 + (260 * s) / speedMax) * Math.PI) / 180;
          return <text key={s} x={150 + 90 * Math.sin(a)} y={130 - 90 * Math.cos(a)} textAnchor="middle" className="dial-tick">{units.speed(s)}</text>;
        })}
        <g fill="none" strokeWidth="9">
          <path d={arc(150, 126, 71, -128, -4)} stroke={C.line} /><path d={arc(150, 126, 71, 128, 4)} stroke={C.line} />
          {car.throttle > 0.01 && <path d={arc(150, 126, 71, -128, -128 + 124 * car.throttle)} stroke={C.green} />}
          {car.brake > 0.01 && <path d={arc(150, 126, 71, 128, 128 - 124 * car.brake)} stroke={C.hot} />}
        </g>
        <text x="150" y="128" textAnchor="middle" className="dial-speed">{units.speed(car.speed)}</text>
        <text x="150" y="145" textAnchor="middle" className="dial-unit">{units.speedLabel}</text>
        <text key={gear} x="150" y="194" textAnchor="middle" className="dial-gear" fill={car.pitLimiter ? C.amber : '#fff'}>{gear}</text>
        <g transform="translate(150 215)"><g transform="skewX(-12)">
          <rect x="-30" y="-10" width="60" height="22" fill={car.drs ? C.green : 'none'} stroke={car.drs ? C.green : car.drsAllowed ? C.green : C.field} strokeWidth="2" /></g>
          <text y="6.5" textAnchor="middle" className="dial-drs" fill={car.drs ? '#04180e' : C.muted}>DRS</text></g>
        <text x="58" y="226" textAnchor="middle" className="dial-unit">ACEL</text><text x="242" y="226" textAnchor="middle" className="dial-unit">TRAV</text>
      </svg>
      {h >= 260 && <div className="stat-row">{cells.map((c) => <div key={c.l}><span>{c.l}</span><b style={{ color: c.c }}>{c.v}</b></div>)}</div>}
    </Panel>
  );
}

// ---------- Mapa ----------
const miniLabels = { invalid: 'Inválida ou boxes', baseline: 'Primeiro registo', purple: 'Melhor da sessão', green: 'Melhor pessoal', yellow: 'Mais lento', current: 'Em curso' };
export function MiniStrip({ values, split }: { values?: LapState['miniSectors']; split?: number[] }) {
  return <div className="mini-strip" aria-label="Minissetores por distância">
    {Array.from({ length: MINI_COUNT }, (_, i) => {
      const m = values?.[i];
      const label = `M${i + 1} · ${m ? miniLabels[m] : 'Sem dados'}`;
      return <i key={i} title={label} aria-label={label} role="img" data-state={m ?? 'none'} data-split={split?.includes(i)} style={m ? { background: MS_COLOR[m] } : undefined} />;
    })}
  </div>;
}

export function MiniKey() {
  return <div className="mini-key">
    {([['purple', 'Sessão'], ['green', 'Pessoal'], ['yellow', 'Mais lento'], ['baseline', '1.º registo'], ['invalid', 'Inválida']] as const)
      .map(([k, l]) => <span key={k}><i style={{ background: MS_COLOR[k] }} />{l}</span>)}
  </div>;
}

const FLAG_LINE: Record<string, string> = { sc: C.yellow, vsc: C.yellow, red: C.hot };

export function WMap({ w, h, options, hideHeader }: WidgetProps) {
  const map = useStore((s) => s.heavy?.map ?? null);
  const session = useStore((s) => s.snap?.session);
  const lap = useStore((s) => s.snap?.lap);
  const tower = useStore((s) => s.snap?.tower ?? EMPTY) as CarRow[];
  const [previous, setPrevious] = useState(false);
  const [box, size] = useSize<HTMLDivElement>();
  const records = useStore(s => s.snap?.laps);
  const prior = records?.find(r => r.n === lap?.previousLap);
  const variant = (options?.variante as string) ?? 'Minissetores';
  const minis = variant === 'Minissetores';
  const reviewing = minis && previous && !!lap?.previousLap;
  const frac = lap?.lapFraction ?? 0;
  const secs = [0, 1, 2].map((i) => {
    const l = `S${i + 1}`;
    const done = lap?.sectorMs[i];
    if (lap && done && lap.sector - 1 > i) {
      const sb = lap.sessionBestSectors[i], pb = lap.bestSectors[i];
      return { l, v: (done / 1000).toFixed(3), c: sb !== null && done <= sb ? C.purple : pb === null || done <= pb ? C.green : C.yellow };
    }
    if (lap && lap.sector - 1 === i) {
      const before = (lap.sectorMs[0] ?? 0) + (i === 2 ? lap.sectorMs[1] ?? 0 : 0);
      return { l, v: ((lap.currentMs - (i ? before : 0)) / 1000).toFixed(1), c: C.text };
    }
    return { l, v: '—', c: C.line };
  });
  if (reviewing) {
    [prior?.s1, prior?.s2, prior?.s3].forEach((time, i) => {
      const best = lap.bestSectors[i];
      const overall = lap.sessionBestSectors[i];
      secs[i].v = time ? (time / 1000).toFixed(3) : '—';
      secs[i].c = !time ? C.line : !prior?.valid ? C.bad : overall && time <= overall ? C.purple : best && time <= best ? C.green : C.yellow;
    });
  }
  const me = tower.find((r) => r.isPlayer);
  const cars: MapCar[] = reviewing ? [] : [
    ...(options?.Rivais === false ? [] : tower.filter((r) => !r.isPlayer && ['run', 'in', 'out'].includes(r.status)).map((r) => ({
      id: r.idx, f: r.lapFraction, color: r.color, code: me && Math.abs(me.pos - r.pos) === 1 ? r.code : undefined,
    }))),
    ...(lap ? [{ id: -1, f: frac, color: C.red, player: true }] : []),
  ];
  // O mapa mostra a volta atual por cima da anterior, para nunca ficar vazio no início da volta.
  const L = session?.trackLength || map?.length || 1;
  return (
    <Panel w={w} h={h} title={session?.trackName ?? 'MAPA'} right={session ? `${(L / 1000).toFixed(3)} km` : ''} hideHeader={hideHeader} label="Mapa da pista">
      {minis && h >= 260 && <div className="map-switch">
        <button aria-pressed={!reviewing} onClick={() => setPrevious(false)}>
          <span>V{lap?.num ?? '—'} <small>Atual</small></span><MiniStrip values={lap?.miniSectors} />
        </button>
        <button disabled={!lap?.previousLap} aria-pressed={reviewing} onClick={() => setPrevious(true)}>
          <span>V{lap?.previousLap || '—'} <small>Anterior</small></span><MiniStrip values={lap?.previousMini} />
        </button>
      </div>}
      <div ref={box} style={{ flex: 1, minHeight: 0, overflow: 'hidden' }}>
        {!map ? <Empty>O mapa aparece assim que o jogo indicar a pista.</Empty> : (
          <TrackView map={map} w={size.w} h={size.h} length={L} s2={session?.sector2Start ?? 0} s3={session?.sector3Start ?? 0} cars={cars}
            minis={minis ? (reviewing ? lap?.previousMini : lap?.miniSectors) : undefined}
            sectors={variant === 'Setores' ? secs.map((s) => (s.c === C.line || s.c === C.text ? null : s.c)) : undefined}
            zones={reviewing ? [] : session?.yellowZones} flag={FLAG_LINE[session?.flag ?? ''] ?? null}
            label={reviewing ? 'Traçado da volta anterior' : 'Traçado da volta atual e posição dos carros'} />
        )}
      </div>
      {minis && h >= 380 && <MiniKey />}
      {h >= 220 && <Sectors readings={secs} invalid={!reviewing && lap?.invalid} compact />}
    </Panel>
  );
}

// ---------- Estratégia ----------
export function WStrategy({ w, h, hideHeader }: WidgetProps) {
  const st = useStore((s) => s.snap?.strategy);
  const session = useStore((s) => s.snap?.session);
  const lap = useStore((s) => s.snap?.lap);
  const stints = useStore((s) => s.snap?.stints ?? EMPTY);
  if (!session || !st) return <Panel w={w} h={h} title="ESTRATÉGIA" hideHeader={hideHeader}><Empty>À espera da sessão.</Empty></Panel>;
  const total = Math.max(1, session.totalLaps || (lap?.num ?? 1) + 10);
  const cur = lap?.num ?? 1;
  const pct = (l: number) => `${Math.max(0, Math.min(100, ((l - 1) / total) * 100)).toFixed(2)}%`;
  const cheap = st.cheapStop;
  const win = session.pitWindow;
  const winTxt = cheap ? 'PARAR AGORA' : win ? `JANELA V${win.ideal}–V${win.latest}` : st.tyreLimitLap ? `LIMITE PNEU V${st.tyreLimitLap}` : 'SEM JANELA';
  const rejoin = st.rejoinPos ? ` · regressas em P${st.rejoinPos}${st.rejoinBehind ? `, atrás do ${st.rejoinBehind}` : ''}` : '';
  const line = cheap === 'red' ? 'Bandeira vermelha: troca de pneus sem perder tempo.'
    : cheap === 'sc' ? `Paragem agora: perdes ${st.effectiveLossS.toFixed(1)} s em vez de ${st.pitLossS.toFixed(1)} s${rejoin}.`
      : cheap === 'vsc' ? `Paragem com VSC: perdes ${st.effectiveLossS.toFixed(1)} s${rejoin}.`
        : `Perda no pit ${st.pitLossS.toFixed(1)} s${st.pitLossMeasured ? '' : ' (estimada)'}${rejoin}.`;
  const winStart = cheap ? cur - 0.5 : win?.ideal ?? st.tyreLimitLap ?? null;
  const winEnd = cheap ? cur + 1.5 : win?.latest ?? (st.tyreLimitLap ? st.tyreLimitLap + 3 : null);
  return (
    <Panel w={w} h={h} title="ESTRATÉGIA" right={<span style={{ color: cheap ? C.yellow : C.muted }}>{winTxt}</span>} hideHeader={hideHeader}>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 8, padding: '8px 14px 10px', minHeight: 0 }}>
        <div style={{ position: 'relative', height: 22, background: C.inner }}>
          {stints.map((s) => {
            const end = s.endLap ?? cur;
            return <div key={s.n} style={{ position: 'absolute', left: pct(s.startLap), top: 0, bottom: 0, width: `calc(${pct(end + 1)} - ${pct(s.startLap)})`, background: compound(s.compound).color, opacity: s.endLap ? 0.6 : 1 }} />;
          })}
          {st.tyreLimitLap && st.tyreLimitLap > cur && (
            <div style={{ position: 'absolute', left: pct(cur + 1), top: 0, bottom: 0, width: `calc(${pct(Math.min(total, st.tyreLimitLap) + 1)} - ${pct(cur + 1)})`, background: compound(stints[stints.length - 1]?.compound ?? 17).color, opacity: 0.35 }} />
          )}
          {winStart !== null && winEnd !== null && (
            <div style={{ position: 'absolute', left: pct(winStart), top: -3, bottom: -3, width: `calc(${pct(winEnd + 1)} - ${pct(winStart)})`, border: cheap ? `2px solid ${C.yellow}` : `2px dashed ${C.text}` }} />
          )}
          <div style={{ position: 'absolute', left: pct(cur + (lap?.lapFraction ?? 0)), top: -5, bottom: -5, width: 3, background: C.red }} />
        </div>
        <div style={{ position: 'relative', height: 14, ...mono, fontSize: 11, color: C.muted }}>
          <span style={{ position: 'absolute', left: 0 }}>V1</span>
          <span style={{ position: 'absolute', left: pct(cur), transform: 'translateX(-50%)', color: C.text }}>V{cur}</span>
          <span style={{ position: 'absolute', right: 0 }}>V{total}</span>
        </div>
        <div style={{ fontSize: 14, fontWeight: 600 }}>{line}</div>
      </div>
    </Panel>
  );
}

// ---------- Engenheiro (rádio) ----------
export function WRadio({ w, h, options, hideHeader }: WidgetProps) {
  const radio = useStore((s) => s.snap?.radio ?? EMPTY);
  const send = useStore((s) => s.send);
  const [asking, setAsking] = useState(false);
  const [q, setQ] = useState('');
  const [dismissed, setDismissed] = useState<number | null>(null);
  const history = options?.variante === 'Histórico';
  const last = radio[radio.length - 1];
  const showSug = last?.suggestion && dismissed !== last.id;
  const ask = () => { if (q.trim()) { send({ type: 'ask', text: q.trim() }); setQ(''); setAsking(false); } };
  const kindColor = (k: string) => (k === 'alert' ? C.bad : k === 'warn' ? C.amber : k === 'driver' ? C.blue : C.text);
  return (
    <section className="w" style={{ width: w, height: h, borderLeft: `3px solid ${C.red}` }} aria-label="Engenheiro de corrida">
      {!hideHeader && <div className="wh"><span>ENGENHEIRO · IA</span><span style={{ ...mono, letterSpacing: 0 }}>{last ? `V${last.lap} · ${last.sessionTime}` : ''}</span></div>}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8, padding: '10px 12px', minHeight: 0 }}>
        {history ? (
          <div className="scroll" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 6 }} aria-live="polite">
            {radio.length === 0 && <span className="muted" style={{ fontSize: 14 }}>Sem mensagens.</span>}
            {radio.slice().reverse().map((m) => (
              <p key={m.id} style={{ margin: 0, fontSize: 14, lineHeight: 1.3, color: kindColor(m.kind) }}><span style={{ ...mono, fontSize: 12, color: C.muted }}>V{m.lap} {m.sessionTime} </span>{m.text}</p>
            ))}
          </div>
        ) : (
          <p style={{ margin: 0, fontSize: 16, fontWeight: 600, lineHeight: 1.3, color: last ? kindColor(last.kind) : C.muted, overflow: 'hidden' }} aria-live="polite">
            {last ? last.text : 'Rádio em silêncio. O engenheiro fala quando houver algo útil.'}
          </p>
        )}
        {asking ? (
          <form style={{ display: 'flex', gap: 8, marginTop: 'auto' }} onSubmit={(e) => { e.preventDefault(); ask(); }}>
            <input className="field" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Pergunta ao engenheiro (ex.: como estão os pneus?)" style={{ height: 32 }} aria-label="Pergunta ao engenheiro" />
            <button type="submit" className="btn primary" style={{ height: 32 }}>Enviar</button>
            <button type="button" className="btn" style={{ height: 32 }} onClick={() => setAsking(false)}>Fechar</button>
          </form>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 'auto' }}>
            <span style={{ flex: 1, fontSize: 13, color: C.muted, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{showSug ? last!.suggestion : ''}</span>
            {showSug && <>
              <button type="button" className="btn primary" style={{ height: 32, fontSize: 13 }} onClick={() => { send({ type: 'radio-ack', id: last!.id, accept: true }); setDismissed(last!.id); }}>Aceitar</button>
              <button type="button" className="btn" style={{ height: 32, fontSize: 13, fontWeight: 700 }} onClick={() => { send({ type: 'radio-ack', id: last!.id, accept: false }); setDismissed(last!.id); }}>Ignorar</button>
            </>}
            <button type="button" aria-label="Falar com o engenheiro" title="Perguntar ao engenheiro" onClick={() => setAsking(true)} style={{ width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', background: C.line, border: 0, color: C.text }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="9" y="3" width="6" height="12" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

// ---------- Meteorologia ----------
export function WWeather({ w, h, options, hideHeader }: WidgetProps) {
  const session = useStore((s) => s.snap?.session);
  const units = useUnits();
  const nowOnly = options?.variante === 'Só agora';
  if (!session) return <Panel w={w} h={h} title="METEOROLOGIA" hideHeader={hideHeader}><Empty>À espera da sessão.</Empty></Panel>;
  const wet = session.weather >= 3;
  const seen = new Set<number>();
  const rows = session.forecast.filter((f) => f.offsetMin > 0 && !seen.has(f.offsetMin) && seen.add(f.offsetMin)).slice(0, 5);
  return (
    <Panel w={w} h={h} title="METEOROLOGIA" right={wet ? 'Pista molhada' : 'Pista seca'} hideHeader={hideHeader}>
      <div style={{ display: 'flex', gap: 16, padding: '12px 14px', borderBottom: `1px solid ${C.line}` }}>
        <div style={{ display: 'flex', flexDirection: 'column' }}><span className="lbl">AR</span><span style={{ ...mono, fontSize: 26, fontWeight: 500 }}>{units.temp(session.airTemp)}°</span></div>
        <div style={{ display: 'flex', flexDirection: 'column' }}><span className="lbl">PISTA</span><span style={{ ...mono, fontSize: 26, fontWeight: 500 }}>{units.temp(session.trackTemp)}°</span></div>
        <div style={{ display: 'flex', flexDirection: 'column', marginLeft: 'auto', alignItems: 'flex-end' }}><span className="lbl">AGORA</span><span style={{ fontSize: 17, fontWeight: 700 }}>{WEATHER[session.weather]?.name ?? '—'}</span></div>
      </div>
      {!nowOnly && (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-around', padding: '4px 14px 8px', minHeight: 0 }}>
          {rows.length === 0 && <span className="muted" style={{ fontSize: 13 }}>Sem previsão nesta sessão.</span>}
          {rows.map((r) => {
            const rain = r.weather >= 3;
            return (
              <div key={r.offsetMin} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ width: 58, flex: 'none', whiteSpace: 'nowrap', letterSpacing: '-.04em', ...mono, fontSize: 13, color: C.muted }}>+{r.offsetMin} min</span>
                {rain
                  ? <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={C.blue} strokeWidth="2" aria-hidden="true"><path d="M7 14a4 4 0 1 1 1-7.9A5 5 0 0 1 18 8a3 3 0 0 1 0 6Z" /><path d="M9 17l-1 3M13 17l-1 3M17 17l-1 3" /></svg>
                  : <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={C.muted} strokeWidth="2" aria-hidden="true"><path d="M7 17a4 4 0 1 1 1-7.9A5 5 0 0 1 18 11a3 3 0 0 1 0 6Z" /></svg>}
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                  <span style={{ fontSize: 14, fontWeight: 600 }}>{WEATHER[r.weather]?.name ?? '—'}</span>
                  <div style={{ height: 4, background: C.line }}><div style={{ height: 4, width: `${r.rain}%`, background: C.blue }} /></div>
                </div>
                <span style={{ width: 40, textAlign: 'right', ...mono, fontSize: 14, color: r.rain >= 40 ? C.blue : C.muted }}>{r.rain}%</span>
              </div>
            );
          })}
        </div>
      )}
    </Panel>
  );
}

/** Relógio para widgets que precisam de refrescar sem dados novos. */
export function useTick(ms: number) {
  const [, set] = useState(0);
  useEffect(() => { const t = setInterval(() => set((x) => x + 1), ms); return () => clearInterval(t); }, [ms]);
}
