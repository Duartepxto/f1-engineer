// Widgets de corrida: classificação, mostrador, mapa, estratégia, rádio, meteorologia.
import { useMemo, useState, useEffect } from 'react';
import { useStore, useUnits, EMPTY } from '../store';
import { compound, formatLap, WEATHER, ERS_MODE, FUEL_MIX } from '../../shared/f1';
import { Panel, Empty, C, mono, type WidgetProps } from '../components/common';
import type { TrackMap } from '../../shared/types';

const fmtGap = (ms: number | null) => (ms === null ? '—' : `+${(ms / 1000).toFixed(3)}`);

// ---------- Classificação ----------
export function WTower({ w, h, options, hideHeader }: WidgetProps) {
  const tower = useStore((s) => s.snap?.tower ?? EMPTY);
  const lap = useStore((s) => s.snap?.lap);
  const session = useStore((s) => s.snap?.session);
  const quali = session?.kind !== 'corrida';
  const compact = w < 390;
  let rows = tower;
  if (options?.variante === 'Só à minha volta (±3)') {
    const me = tower.findIndex((r) => r.isPlayer);
    rows = tower.slice(Math.max(0, me - 3), me + 4);
  }
  const rh = rows.length ? Math.max(22, Math.floor((h - (hideHeader ? 0 : 30) - 28) / Math.max(rows.length, 10))) : 30;
  return (
    <Panel w={w} h={h} title="CLASSIFICAÇÃO" right={session?.totalLaps && !quali ? `VOLTA ${lap?.num ?? 0} / ${session.totalLaps}` : session?.name?.toUpperCase()} hideHeader={hideHeader}>
      <div style={{ height: 26, flex: 'none', display: 'flex', alignItems: 'center', padding: '0 10px', fontSize: 11, fontWeight: 700, letterSpacing: '.1em', color: C.muted }}>
        <span style={{ width: 30, textAlign: 'right' }}>P</span><span style={{ flex: 1, paddingLeft: 24 }}>PILOTO</span>
        <span style={{ width: 78, textAlign: 'right' }}>{quali ? 'MELHOR' : 'INTERV.'}</span>
        {!compact && <span style={{ width: 82, textAlign: 'right' }}>{quali ? 'GAP' : 'LÍDER'}</span>}
        <span style={{ width: 56, textAlign: 'right' }}>PNEU</span>
      </div>
      {rows.length === 0 && <Empty>À espera da classificação.</Empty>}
      {rows.map((r, i) => {
        const tag = r.pit ? r.pit : r.status === 'dnf' ? 'DNF' : r.status === 'out' ? 'OUT' : r.drs ? 'DRS' : '';
        const tagC = r.pit || r.status === 'out' ? C.amber : r.status === 'dnf' ? C.bad : C.green;
        const c = compound(r.compound);
        return (
          <div key={r.idx} style={{
            height: rh, flex: 'none', display: 'flex', alignItems: 'center', padding: '0 10px', borderTop: `1px solid ${C.line2}`,
            ...(r.isPlayer ? { background: '#34344a', boxShadow: `inset 3px 0 0 ${C.red}` } : {}),
          }}>
            <span style={{ width: 30, textAlign: 'right', ...mono, fontSize: 15, fontWeight: 700 }}>{r.pos}</span>
            <span style={{ width: 4, height: Math.min(22, rh - 6), background: r.color, margin: '0 10px' }} />
            <span style={{ flex: 1, minWidth: 44, fontSize: 18, fontWeight: 700, letterSpacing: '.04em', overflow: 'hidden' }} title={r.name}>{r.code}</span>
            <span style={{ width: compact ? 32 : 40, fontSize: 11, fontWeight: 700, letterSpacing: '.06em', color: tagC }}>{tag}</span>
            <span style={{ width: 78, textAlign: 'right', ...mono, fontSize: 14 }}>{quali ? formatLap(r.bestLapMs) : i === 0 && r.pos === 1 ? 'LÍDER' : fmtGap(r.intervalMs)}</span>
            {!compact && <span style={{ width: 82, textAlign: 'right', ...mono, fontSize: 14, color: C.muted }}>{r.pos === 1 ? '—' : fmtGap(r.gapLeaderMs)}</span>}
            <span style={{ width: 56, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 6, ...mono, fontSize: 13, color: C.muted }}>
              <i title={c.name} style={{ width: 16, height: 16, borderRadius: '50%', border: `3px solid ${c.color}`, display: 'inline-block' }} />{r.tyreAge}
            </span>
          </div>
        );
      })}
    </Panel>
  );
}

// ---------- Mostrador ----------
export function WDash({ w, h, options, hideHeader }: WidgetProps) {
  const car = useStore((s) => s.snap?.car);
  const units = useUnits();
  const minimal = options?.variante === 'Minimal';
  if (!car) return <Panel w={w} h={h} title="MOSTRADOR" hideHeader={hideHeader}><Empty>À espera da telemetria do carro.</Empty></Panel>;
  const lit = Math.round((car.revPct / 100) * 15);
  const thr = Math.round(car.throttle * 100);
  const brk = Math.round(car.brake * 100);
  const gear = car.gear === 0 ? 'N' : car.gear < 0 ? 'R' : String(car.gear);
  let cells = [
    { l: 'DRS', v: car.drs ? 'ABERTO' : car.drsAllowed ? 'DISPONÍVEL' : 'FECHADO', c: car.drs || car.drsAllowed ? C.green : C.muted },
    { l: 'MODO ERS', v: (ERS_MODE[car.ersMode] ?? '—').toUpperCase(), c: C.text },
    { l: 'BIAS', v: `${car.brakeBias}%`, c: C.text },
    { l: 'MISTURA', v: (FUEL_MIX[car.fuelMix] ?? '—').toUpperCase(), c: C.text },
  ];
  if (w >= 700) cells = cells.concat([
    { l: 'BATERIA', v: `${Math.round(car.ersPct)}%`, c: car.ersPct < 25 ? C.amber : C.text },
    { l: 'COMBUSTÍVEL', v: `${car.fuelLapsMargin >= 0 ? '+' : ''}${car.fuelLapsMargin.toFixed(1)} v`, c: car.fuelLapsMargin >= 0 ? C.green : C.bad },
  ]);
  const big = Math.min(128, (h - 140) * 1.05, w * 0.22);
  return (
    <Panel w={w} h={h} title="MOSTRADOR" right={<span style={{ ...mono, letterSpacing: 0 }}>{car.rpm} RPM</span>} hideHeader={hideHeader}>
      {!minimal && (
        <div style={{ display: 'flex', gap: 4, padding: '12px 12px 0' }} aria-hidden="true">
          {Array.from({ length: 15 }, (_, i) => (
            <i key={i} style={{ flex: 1, height: 14, borderRadius: 2, background: i < lit ? (i < 5 ? C.green : i < 10 ? C.red : C.blue) : C.line }} />
          ))}
        </div>
      )}
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 18, padding: '0 16px', minHeight: 0 }}>
        <div style={{ width: 10, height: '62%', background: C.line, display: 'flex', alignItems: 'flex-end' }} aria-hidden="true"><div style={{ width: 10, height: `${thr}%`, background: C.green }} /></div>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
          <span className="lbl12">{units.speedLabel}</span>
          <span style={{ ...mono, fontSize: Math.min(54, big * 0.42), fontWeight: 500, lineHeight: 1 }}>{units.speed(car.speed)}</span>
        </div>
        <div style={{ ...mono, fontSize: Math.max(40, big), fontWeight: 700, lineHeight: 1, color: car.pitLimiter ? C.amber : C.text }} aria-label={`Mudança ${gear}`}>{gear}</div>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
          <span className="lbl12">ACEL · TRAV</span>
          <span style={{ ...mono, fontSize: Math.min(26, big * 0.2), fontWeight: 500, lineHeight: 1.2 }}>{thr} · {brk}</span>
        </div>
        <div style={{ width: 10, height: '62%', background: C.line, display: 'flex', alignItems: 'flex-end' }} aria-hidden="true"><div style={{ width: 10, height: `${brk}%`, background: C.red }} /></div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cells.length},minmax(0,1fr))`, borderTop: `1px solid ${C.line}` }}>
        {cells.map((c) => (
          <div key={c.l} style={{ padding: '8px 12px', borderRight: `1px solid ${C.line}`, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
            <span className="lbl">{c.l}</span>
            <span style={{ ...mono, fontSize: 17, fontWeight: 500, color: c.c, whiteSpace: 'nowrap', overflow: 'hidden' }}>{c.v}</span>
          </div>
        ))}
      </div>
    </Panel>
  );
}

// ---------- Mapa ----------
interface Geo { d: string; at(f: number): [number, number]; vb: string; stroke: number }
function useGeo(map: TrackMap | null): Geo | null {
  return useMemo(() => {
    if (!map || map.points.length < 10) return null;
    const pts = map.points;
    const { minX, maxX, minZ, maxZ } = map.bounds;
    const span = Math.max(maxX - minX, maxZ - minZ) || 1;
    const pad = span * 0.06;
    const vb = `${minX - pad} ${minZ - pad} ${maxX - minX + pad * 2} ${maxZ - minZ + pad * 2}`;
    const d = `M${pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L')}${map.complete ? ' Z' : ''}`;
    const at = (f: number): [number, number] => {
      const x = (((f % 1) + 1) % 1) * (pts.length - 1);
      const i = Math.floor(x);
      const a = pts[i], b = pts[Math.min(pts.length - 1, i + 1)];
      const t = x - i;
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    };
    return { d, at, vb, stroke: span / 60 };
  }, [map?.points.length, map?.complete, map?.trackId]); // eslint-disable-line react-hooks/exhaustive-deps
}

const MS_COLOR = { purple: C.purple, green: C.green, yellow: C.yellow, current: C.text } as const;

export function WMap({ w, h, options, hideHeader }: WidgetProps) {
  const map = useStore((s) => s.heavy?.map ?? null);
  const session = useStore((s) => s.snap?.session);
  const lap = useStore((s) => s.snap?.lap);
  const tower = useStore((s) => s.snap?.tower ?? EMPTY);
  const geo = useGeo(map);
  const variant = (options?.variante as string) ?? 'Mini-setores';
  const showRivals = options?.Rivais !== false;
  const title = variant === 'Setores' ? 'MAPA · SETORES' : variant === 'Só traçado' ? 'MAPA' : 'MAPA · MINI-SETORES';
  const right = session ? `${session.trackShort.toUpperCase()} · ${(session.trackLength / 1000).toFixed(3)} KM` : '';
  const L = session?.trackLength || 1;
  const B = [0, (session?.sector2Start ?? L / 3) / L, (session?.sector3Start ?? (2 * L) / 3) / L, 1];
  const frac = lap?.lapFraction ?? 0;
  const secs = [0, 1, 2].map((i) => {
    const done = lap?.sectorMs[i];
    if (lap && done && lap.sector - 1 > i) {
      const sb = lap.sessionBestSectors[i], pb = lap.bestSectors[i];
      return { l: `SETOR ${i + 1}`, v: (done / 1000).toFixed(3), c: sb !== null && done <= sb ? C.purple : pb === null || done <= pb ? C.green : C.yellow };
    }
    if (lap && lap.sector - 1 === i) {
      const before = (lap.sectorMs[0] ?? 0) + (i === 2 ? lap.sectorMs[1] ?? 0 : 0);
      return { l: `SETOR ${i + 1}`, v: ((lap.currentMs - (i ? before : 0)) / 1000).toFixed(1), c: C.text };
    }
    return { l: `SETOR ${i + 1}`, v: '—', c: C.line };
  });
  const me = tower.find((r) => r.isPlayer);
  const rivals = showRivals && me ? tower.filter((r) => r.pos === me.pos - 1 || r.pos === me.pos + 1) : [];
  const N = 24, SL = 100 / N;
  const segs = (lap?.miniSectors ?? []).map((m, i) => ({ m, i })).filter((s) => s.m);
  const sw = geo?.stroke ?? 10;
  return (
    <Panel w={w} h={h} title={title} right={right} hideHeader={hideHeader} label="Mapa da pista">
      <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
        {!geo ? <Empty>O traçado é desenhado a partir da posição do carro durante a primeira volta.</Empty> : (
          <svg viewBox={geo.vb} style={{ position: 'absolute', inset: '8px 8px 0 8px', width: 'calc(100% - 16px)', height: 'calc(100% - 8px)' }} role="img" aria-label="Traçado com os mini-setores da volta atual e a posição dos carros">
            <path d={geo.d} fill="none" stroke="#3a3a4e" strokeWidth={sw * 1.6} strokeLinejoin="round" />
            {(session?.yellowZones ?? []).map((z, i) => (
              <path key={i} d={geo.d} pathLength={100} fill="none" stroke={C.yellow} strokeOpacity={0.35} strokeWidth={sw * 3} strokeLinejoin="round" strokeDasharray={`${((z.end - z.start) * 100).toFixed(2)} 100`} strokeDashoffset={(-z.start * 100).toFixed(2)} />
            ))}
            {variant === 'Mini-setores' && segs.map(({ m, i }) => {
              const len = m === 'current' ? Math.max(0, frac * 100 - i * SL) : SL;
              return <path key={i} d={geo.d} pathLength={100} fill="none" stroke={MS_COLOR[m!]} strokeWidth={sw * 0.8} strokeDasharray={`${len.toFixed(3)} ${(100 - len).toFixed(3)}`} strokeDashoffset={(-i * SL).toFixed(3)} />;
            })}
            {variant === 'Setores' && secs.map((s, i) => s.c !== C.line && (
              <path key={i} d={geo.d} pathLength={100} fill="none" stroke={s.c} strokeWidth={sw * 0.8}
                strokeDasharray={`${(((lap?.sector ?? 1) - 1 === i ? frac - B[i] : B[i + 1] - B[i]) * 100).toFixed(3)} 100`} strokeDashoffset={(-B[i] * 100).toFixed(3)} />
            ))}
            {[[0, 'S/F'], [B[1], 'S2'], [B[2], 'S3']].map(([f, l]) => {
              const q = geo.at(f as number);
              return (
                <g key={l as string}>
                  <circle cx={q[0]} cy={q[1]} r={sw * 0.7} fill={C.bg} stroke={C.text} strokeWidth={sw * 0.3} />
                  <text x={q[0] + sw * 1.4} y={q[1] - sw * 1.2} fill={C.muted} fontSize={sw * 2.2} fontWeight={700} fontFamily="Titillium Web">{l}</text>
                </g>
              );
            })}
            {rivals.map((r) => {
              const q = geo.at(r.lapFraction);
              return (
                <g key={r.idx}>
                  <circle cx={q[0]} cy={q[1]} r={sw * 0.9} fill={r.color} stroke={C.bg} strokeWidth={sw * 0.3} />
                  <text x={q[0] + sw * 1.4} y={q[1] + sw * 2.6} fill={C.text} fontSize={sw * 2.2} fontWeight={700} fontFamily="Titillium Web">{r.code}</text>
                </g>
              );
            })}
            {(() => { const q = geo.at(frac); return <circle cx={q[0]} cy={q[1]} r={sw * 1.3} fill={C.red} stroke="#fff" strokeWidth={sw * 0.4} />; })()}
          </svg>
        )}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 1, background: C.line, borderTop: `1px solid ${C.line}`, flex: 'none' }}>
        {secs.map((s) => (
          <div key={s.l} style={{ background: C.panel, padding: '8px 12px', display: 'flex', flexDirection: 'column', boxShadow: `inset 0 3px 0 ${s.c}` }}>
            <span className="lbl">{s.l}</span>
            <span style={{ ...mono, fontSize: 18, fontWeight: 500 }}>{s.v}</span>
          </div>
        ))}
      </div>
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
    <Panel w={w} h={h} title="METEOROLOGIA" right={wet ? 'PISTA MOLHADA' : 'PISTA SECA'} hideHeader={hideHeader}>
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
                <span style={{ width: 52, ...mono, fontSize: 13, color: C.muted }}>+{r.offsetMin} min</span>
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
