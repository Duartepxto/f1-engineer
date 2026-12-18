// Página de Setup: setup recebido do jogo, sensações do piloto, o que a telemetria mostra,
// propostas do engenheiro (regras locais) e versões de setup.
import { useEffect, useMemo, useState } from 'react';
import { useStore, EMPTY } from '../store';
import { formatLap } from '../../shared/f1';
import { C, mono } from '../components/common';
import type { CarSetupInfo } from '../../shared/types';

type Key = keyof Omit<CarSetupInfo, 'tyrePressure'> | 'pf' | 'pr';
interface Row { sec?: string; n: string; k: Key; min: number; max: number; u: string; step: number }

const ROWS: Row[] = [
  { sec: 'AERODINÂMICA', n: 'Asa dianteira', k: 'frontWing', min: 0, max: 50, u: '', step: 1 },
  { n: 'Asa traseira', k: 'rearWing', min: 0, max: 50, u: '', step: 1 },
  { sec: 'TRANSMISSÃO', n: 'Diferencial em aceleração', k: 'onThrottle', min: 10, max: 100, u: '%', step: 5 },
  { n: 'Diferencial sem aceleração', k: 'offThrottle', min: 10, max: 100, u: '%', step: 5 },
  { sec: 'GEOMETRIA', n: 'Camber diant.', k: 'frontCamber', min: -3.5, max: -2.5, u: '°', step: 0.1 },
  { n: 'Camber tras.', k: 'rearCamber', min: -2.2, max: -1, u: '°', step: 0.1 },
  { n: 'Toe diant.', k: 'frontToe', min: 0, max: 0.5, u: '°', step: 0.01 },
  { n: 'Toe tras.', k: 'rearToe', min: 0.1, max: 0.5, u: '°', step: 0.01 },
  { sec: 'SUSPENSÃO', n: 'Suspensão diant.', k: 'frontSuspension', min: 1, max: 41, u: '', step: 1 },
  { n: 'Suspensão tras.', k: 'rearSuspension', min: 1, max: 41, u: '', step: 1 },
  { n: 'Barra estabilizadora diant.', k: 'frontAntiRollBar', min: 1, max: 21, u: '', step: 1 },
  { n: 'Barra estabilizadora tras.', k: 'rearAntiRollBar', min: 1, max: 21, u: '', step: 1 },
  { n: 'Altura diant.', k: 'frontRideHeight', min: 10, max: 45, u: '', step: 1 },
  { n: 'Altura tras.', k: 'rearRideHeight', min: 40, max: 80, u: '', step: 1 },
  { sec: 'TRAVÕES', n: 'Pressão dos travões', k: 'brakePressure', min: 80, max: 100, u: '%', step: 1 },
  { n: 'Repartição de travagem', k: 'brakeBias', min: 50, max: 70, u: '%', step: 1 },
  { sec: 'PNEUS', n: 'Pressão diant.', k: 'pf', min: 22.5, max: 29.5, u: ' psi', step: 0.1 },
  { n: 'Pressão tras.', k: 'pr', min: 20.5, max: 26.5, u: ' psi', step: 0.1 },
];

const val = (s: CarSetupInfo, k: Key): number =>
  k === 'pf' ? (s.tyrePressure[0] + s.tyrePressure[1]) / 2 : k === 'pr' ? (s.tyrePressure[2] + s.tyrePressure[3]) / 2 : (s[k] as number);
const fmtv = (x: number, u: string) => (Math.abs(x) < 10 && x % 1 !== 0 ? x.toFixed(2) : String(Math.round(x * 10) / 10)) + u;

interface Proposal { id: string; k: Key; n: string; to: number; why: string }

/** Regras simples de engenharia: sensações + telemetria → até 4 alterações. */
function propose(s: CarSetupInfo, m: number[], chips: Record<string, boolean>, findings: { under: number; over: number }): Proposal[] {
  const out: Proposal[] = [];
  const add = (k: Key, delta: number, why: string) => {
    const r = ROWS.find((x) => x.k === k)!;
    const cur = val(s, k);
    const to = Math.max(r.min, Math.min(r.max, Math.round((cur + delta) / r.step) * r.step));
    if (to !== cur && !out.some((p) => p.k === k)) out.push({ id: k, k, n: r.n, to, why });
  };
  const U = 1, O = 2;
  const entryU = m[0] === U || m[3] === U, midU = m[1] === U || m[4] === U || m[7] === U;
  const exitO = m[2] === O || m[5] === O || chips.spin, entryO = m[0] === O || m[3] === O || chips.inst;
  const fastO = m[6] === O || m[7] === O || m[8] === O;
  if (entryU || findings.under > findings.over + 1) add('frontWing', 2, 'Mais carga à frente para combater a subviragem na entrada das curvas lentas e médias.');
  if (exitO) add('onThrottle', -5, 'Diferencial mais aberto para reduzir a patinagem traseira à saída das curvas.');
  if (midU) add('frontAntiRollBar', -2, 'Frente mais macia na transição: melhora a rotação a meio da curva.');
  if (entryO) add('brakeBias', 1, 'Repartição mais à frente para estabilizar a traseira na travagem.');
  if (chips.lock) add('brakePressure', -2, 'Menos pressão de travão para não bloquear a frente.');
  if (fastO) add('rearWing', 2, 'Mais carga atrás para dar confiança nas curvas rápidas.');
  if (chips.hot) add('pr', -0.4, 'Menos pressão nos traseiros baixa a temperatura de superfície.');
  if (chips.kerb) add('frontSuspension', -3, 'Suspensão mais macia para passar melhor os corretores.');
  if (chips.top) add('rearWing', -2, 'Menos asa traseira para ganhar velocidade de ponta nas retas.');
  return out.slice(0, 4);
}

interface Version { n: number; setup: CarSetupInfo; fromLap: number; feedback: string }

export function SetupPage() {
  const setup = useStore((s) => s.snap?.setup ?? null);
  const session = useStore((s) => s.snap?.session);
  const laps = useStore((s) => s.snap?.laps ?? EMPTY);
  const lapNum = useStore((s) => s.snap?.lap?.num ?? 1);
  const corners = useStore((s) => s.heavy?.corners ?? EMPTY);
  const car = useStore((s) => s.snap?.car);
  const send = useStore((s) => s.send);
  const [m, setM] = useState<number[]>([0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const [chips, setChips] = useState<Record<string, boolean>>({});
  const [text, setText] = useState('');
  const [acc, setAcc] = useState<Record<string, 'ok' | 'no'>>({});
  const [sent, setSent] = useState(false);
  const [versions, setVersions] = useState<Version[]>([]);
  const storeKey = `f1e.setups.${session?.trackId ?? 'x'}`;

  useEffect(() => { try { setVersions(JSON.parse(localStorage.getItem(storeKey) ?? '[]')); } catch { setVersions([]); } }, [storeKey]);
  useEffect(() => {
    if (!setup) return;
    const last = versions[versions.length - 1];
    if (last && JSON.stringify(last.setup) === JSON.stringify(setup)) return;
    const next = [...versions, { n: versions.length + 1, setup, fromLap: lapNum, feedback: '' }].slice(-8);
    setVersions(next);
    setAcc({});
    localStorage.setItem(storeKey, JSON.stringify(next));
  }, [setup]); // eslint-disable-line react-hooks/exhaustive-deps

  const findings = useMemo(() => {
    const under = corners.filter((c) => c.balance === 'sub');
    const over = corners.filter((c) => c.balance === 'sobre');
    const list: { t: string; e: string; s: string }[] = [];
    if (under.length) list.push({ t: `Subviragem em ${under.length} ${under.length === 1 ? 'curva' : 'curvas'}`, e: under.slice(0, 4).map((c) => `${c.name} ${c.minSpeed} km/h`).join(' · '), s: 'Motion Ex (ângulo de deriva)' });
    if (over.length) list.push({ t: `Sobreviragem em ${over.length} ${over.length === 1 ? 'curva' : 'curvas'}`, e: over.slice(0, 4).map((c) => `${c.name} ${c.minSpeed} km/h`).join(' · '), s: 'Motion Ex (ângulo de deriva)' });
    if (car) {
      const hot = car.tyreSurface.map((t, i) => [t, i] as const).filter(([t]) => t > 105);
      if (hot.length) list.push({ t: 'Pneus acima da janela', e: hot.map(([t, i]) => `${['DE', 'DD', 'TE', 'TD'][i]} ${Math.round(t)} °C`).join(' · '), s: 'Car Telemetry' });
      const slip = Math.max(Math.abs(car.slipRatio[2]), Math.abs(car.slipRatio[3]));
      if (slip > 0.1) list.push({ t: 'Patinagem traseira', e: `${(slip * 100).toFixed(0)}% agora`, s: 'Motion Ex' });
    }
    const lost = corners.filter((c) => (c.deltaMs ?? 0) > 50).sort((a, b) => (b.deltaMs ?? 0) - (a.deltaMs ?? 0));
    if (lost.length) list.push({ t: 'Onde perdes tempo', e: lost.slice(0, 3).map((c) => `${c.name} +${((c.deltaMs ?? 0) / 1000).toFixed(3)}`).join(' · '), s: 'calculado pela app' });
    return { list, under: under.length, over: over.length };
  }, [corners, car]);

  const props = setup ? propose(setup, m, chips, findings) : [];
  const accCount = props.filter((p) => acc[p.id] === 'ok').length;
  const L = ['Neutro', 'Subviragem', 'Sobreviragem'], LC = [C.line, C.blue, C.amber];
  const CHIPS: [string, string][] = [['inst', 'Instável na travagem'], ['lock', 'Bloqueia a frente'], ['spin', 'Patina à saída'], ['hot', 'Traseiros sobreaquecem'], ['kerb', 'Salta nos corretores'], ['top', 'Falta velocidade de ponta']];
  const cur = versions[versions.length - 1];
  const hist = versions.map((v, i) => {
    const end = versions[i + 1]?.fromLap ?? Infinity;
    const ls = laps.filter((l) => l.valid && l.n >= v.fromLap && l.n < end).map((l) => l.timeMs);
    const best = ls.length ? Math.min(...ls) : null;
    const last5 = ls.slice(-5);
    return { n: `V${v.n}`, best, avg: last5.length ? last5.reduce((a, b) => a + b, 0) / last5.length : null, fb: v.feedback || (i === versions.length - 1 ? 'Atual' : '—') };
  });
  const bestAll = Math.min(...hist.map((h) => h.best ?? Infinity));

  const submit = () => {
    const parts: string[] = [];
    ['lentas', 'médias', 'rápidas'].forEach((r, ri) => ['entrada', 'meio', 'saída'].forEach((c, ci) => { const v = m[ri * 3 + ci]; if (v) parts.push(`${L[v].toLowerCase()} na ${c} das ${r}`); }));
    CHIPS.forEach(([k, l]) => chips[k] && parts.push(l.toLowerCase()));
    if (text.trim()) parts.push(text.trim());
    if (!parts.length) return;
    send({ type: 'ask', text: `Feedback do setup: ${parts.join('; ')}. O que mudo no setup?` });
    if (cur) {
      const next = versions.map((v) => (v === cur ? { ...v, feedback: parts[0] } : v));
      setVersions(next); localStorage.setItem(storeKey, JSON.stringify(next));
    }
    setSent(true); setTimeout(() => setSent(false), 2500);
  };

  const [step, setStep] = useState(0);
  const [filter, setFilter] = useState('');
  const matching = ROWS.filter(r => r.n.toLocaleLowerCase().includes(filter.trim().toLocaleLowerCase()));
  const head = (l: string, r: string) => <div className="wh"><span>{l}</span><span>{r}</span></div>;
  return (
    <div className="garage">
      <div className="segments garage-tabs">{['Parâmetros','Comportamento e análise','Propostas e versões'].map((label,i) =>
        <button key={label} aria-pressed={step === i} onClick={() => setStep(i)}>{label}</button>)}</div>
    <div className="setup-page" data-step={step} style={{ flex: 1, display: 'flex', gap: 12, padding: 12, minHeight: 0 }}>
      <section className="w" style={{ flex: '820 1 0', minWidth: 0 }}>
        <div style={{ height: 48, flex: 'none', display: 'flex', alignItems: 'center', gap: 14, padding: '0 16px', borderBottom: `1px solid ${C.line}` }}>
          <h1 style={{ margin: 0, fontSize: 18, fontWeight: 900, letterSpacing: '.04em' }}>SETUP · {(session?.trackName ?? 'SEM SESSÃO').toUpperCase()}</h1>
          <span style={{ fontSize: 13, color: C.muted }}>{setup ? 'recebido do jogo' : 'à espera do setup do jogo'}</span>
          <div style={{ marginLeft: 'auto', display: 'flex', border: `1px solid ${C.field}` }}>
            {versions.slice(-3).map((v) => <span key={v.n} style={{ height: 32, display: 'flex', alignItems: 'center', padding: '0 12px', fontSize: 13, fontWeight: 700, ...(v === cur ? { background: C.text, color: C.bg } : { color: C.muted }) }}>V{v.n}{v === cur ? ' atual' : ''}</span>)}
            {props.length > 0 && <span style={{ height: 32, display: 'flex', alignItems: 'center', padding: '0 12px', fontSize: 13, fontWeight: 700, color: C.bad }}>V{(cur?.n ?? 0) + 1} proposta</span>}
          </div>
        </div>
        <div className="scroll" style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '8px 16px 12px', minHeight: 0 }}>
          {!setup && <div className="empty">Entra na pista com o carro para o jogo enviar o setup.</div>}
          {setup && <input type="search" className="setup-search" value={filter} onChange={e => setFilter(e.target.value)} aria-label="Filtrar parâmetros" placeholder="Procurar parâmetro do carro…" />}
          {setup && !matching.length && <div className="empty">Nenhum parâmetro encontrado.</div>}
          {setup && matching.map((r) => {
            const p = props.find((x) => x.k === r.k);
            const a = p ? acc[p.id] : undefined;
            const v = val(setup, r.k);
            const pct = (x: number) => `${Math.max(0, Math.min(100, ((x - r.min) / (r.max - r.min)) * 100)).toFixed(1)}%`;
            return (
              <div key={r.k}>
                {r.sec && <div style={{ height: 28, display: 'flex', alignItems: 'flex-end', paddingBottom: 4, fontSize: 11, fontWeight: 700, letterSpacing: '.14em', color: C.red }}>{r.sec}</div>}
                <div style={{ height: 38, display: 'flex', alignItems: 'center', gap: 14, borderBottom: `1px solid ${C.line2}` }}>
                  <span style={{ width: "45%", fontSize: 14, fontWeight: 600 }}>{r.n}</span>
                  <div style={{ flex: 1, height: 4, background: C.line, position: 'relative' }}>
                    <div style={{ position: 'absolute', top: -6, width: 3, height: 16, background: C.text, left: pct(v) }} />
                    {p && !a && <div style={{ position: 'absolute', top: -6, width: 3, height: 16, background: C.red, left: pct(p.to) }} />}
                  </div>
                  <span style={{ width: 84, textAlign: 'right', ...mono, fontSize: 15, fontWeight: 500 }}>{fmtv(v, r.u)}</span>
                  <span style={{ display: p ? undefined : "none", width: 88, textAlign: 'center', ...mono, fontSize: 13, padding: '3px 0', ...(p ? (a === 'ok' ? { color: C.green, border: `1px solid ${C.green}` } : a === 'no' ? { color: C.muted, border: `1px solid ${C.field}` } : { color: C.bad, border: `1px solid ${C.red}` }) : {}) }}>
                    {p ? (a === 'ok' ? 'aceite' : a === 'no' ? 'ignorado' : `→ ${fmtv(p.to, r.u)}`) : ''}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <div style={{ flex: '526 1 0', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <section className="w" style={{ flex: 'none' }}>
          {head('Comportamento do carro', cur ? `DESDE A VOLTA ${cur.fromLap} · V${cur.n}` : '')}
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 12, padding: '12px 14px', minHeight: 0 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '76px repeat(3,minmax(0,1fr))', gap: 6, alignItems: 'center' }}>
              <span />{['ENTRADA', 'MEIO', 'SAÍDA'].map((x) => <span key={x} className="lbl" style={{ textAlign: 'center' }}>{x}</span>)}
              {['LENTAS', 'MÉDIAS', 'RÁPIDAS'].map((r, ri) => [
                <span key={r} style={{ fontSize: 12, fontWeight: 700, letterSpacing: '.08em', color: C.muted }}>{r}</span>,
                ...[0, 1, 2].map((ci) => {
                  const i = ri * 3 + ci, v = m[i];
                  return (
                    <button key={i} type="button" onClick={() => { const n = m.slice(); n[i] = (n[i] + 1) % 3; setM(n); }}
                      aria-label={`Curvas ${r.toLowerCase()}, ${['entrada', 'meio', 'saída'][ci]}: ${L[v]}`}
                      style={{ height: 44, fontSize: 13, fontWeight: 700, border: `1px solid ${v ? LC[v] : C.field}`, background: v ? `${LC[v]}26` : 'transparent', color: v ? LC[v] : C.muted }}>{L[v]}</button>
                  );
                }),
              ])}
            </div>
            <div style={{ display: 'flex', gap: 16, fontSize: 12, color: C.muted }}><span>Clica para alternar</span><span style={{ color: C.blue }}>■ Subviragem</span><span style={{ color: C.amber }}>■ Sobreviragem</span><span>■ Neutro</span></div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {CHIPS.map(([k, l]) => {
                const on = !!chips[k];
                return <button key={k} type="button" aria-pressed={on} onClick={() => setChips({ ...chips, [k]: !on })} style={{ height: 32, padding: '0 12px', fontSize: 13, fontWeight: 600, border: `1px solid ${on ? C.text : C.field}`, background: on ? C.text : 'transparent', color: on ? C.bg : C.text }}>{l}</button>;
              })}
            </div>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700, letterSpacing: '.1em', color: C.muted }}>NAS TUAS PALAVRAS
              <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="Ex.: a traseira escorrega na saída da curva 4 quando abro o acelerador cedo" style={{ resize: 'none', background: C.bg, border: `1px solid ${C.field}`, color: C.text, fontFamily: 'inherit', fontSize: 14, padding: '8px 10px', letterSpacing: 0 }} />
            </label>
            <button type="button" className="btn primary" style={{ height: 40 }} onClick={() => { submit(); setStep(2); }}>{sent ? 'Enviado — resposta no rádio' : 'Enviar ao engenheiro'}</button>
          </div>
        </section>
        <section className="w" style={{ flex: 1, minHeight: 0 }}>
          {head('O QUE A TELEMETRIA MOSTRA', `${laps.length} VOLTAS ANALISADAS`)}
          <div className="scroll" style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '6px 14px', minHeight: 0 }}>
            {findings.list.length === 0 && <div className="empty">Faz duas voltas completas para a análise aparecer.</div>}
            {findings.list.map((f) => (
              <div key={f.t} style={{ display: 'flex', flexDirection: 'column', gap: 3, padding: '8px 0', borderBottom: `1px solid ${C.line2}` }}>
                <span style={{ fontSize: 15, fontWeight: 700 }}>{f.t}</span>
                <span style={{ ...mono, fontSize: 12 }}>{f.e}</span>
                <span style={{ fontSize: 12, color: C.muted }}>Fonte: {f.s}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div style={{ flex: '526 1 0', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <section className="w" style={{ flex: '0 0 58%', minHeight: 0, borderTop: `3px solid ${C.red}` }}>
          {head(`PROPOSTA DO ENGENHEIRO · V${(cur?.n ?? 0) + 1}`, props.length ? `${accCount} DE ${props.length} ACEITES` : '')}
          <div className="scroll" style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '4px 14px', minHeight: 0 }}>
            {props.length === 0 && <div className="empty">Marca na grelha como está o carro. As propostas aparecem aqui.</div>}
            {setup && props.map((p) => {
              const r = ROWS.find((x) => x.k === p.k)!;
              const a = acc[p.id];
              return (
                <div key={p.id} style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '10px 0', borderBottom: `1px solid ${C.line2}` }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}><span style={{ flex: 1, fontSize: 15, fontWeight: 700 }}>{p.n}</span><span style={{ ...mono, fontSize: 15 }}><span style={{ color: C.muted }}>{fmtv(val(setup, p.k), r.u)}</span> → <b>{fmtv(p.to, r.u)}</b></span></div>
                  <span style={{ fontSize: 13, lineHeight: 1.35, color: C.muted }}>{p.why}</span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button type="button" onClick={() => setAcc({ ...acc, [p.id]: 'ok' })} style={{ height: 30, padding: '0 14px', fontSize: 13, fontWeight: 700, border: a === 'ok' ? 0 : `1px solid ${C.green}`, background: a === 'ok' ? C.green : 'transparent', color: a === 'ok' ? C.bg : C.green }}>Aceitar</button>
                    <button type="button" onClick={() => setAcc({ ...acc, [p.id]: 'no' })} style={{ height: 30, padding: '0 14px', fontSize: 13, fontWeight: 700, border: `1px solid ${C.field}`, background: a === 'no' ? C.field : 'transparent', color: C.text }}>Ignorar</button>
                  </div>
                </div>
              );
            })}
            <p style={{ margin: '10px 0 0', fontSize: 13, lineHeight: 1.4, color: C.muted }}>O F1 25 não aceita alterações de setup por UDP. Aplica estes valores no menu de setup do jogo: a app deteta o setup novo e cria a versão seguinte sozinha. Depois faz 3 voltas para comparar.</p>
          </div>
        </section>
        <section className="w" style={{ flex: 1, minHeight: 0 }}>
          {head('VERSÕES DE SETUP', 'MELHOR · MÉDIA 5 VOLTAS')}
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '6px 14px 10px', minHeight: 0 }}>
            {hist.length === 0 && <div className="empty">Ainda sem versões.</div>}
            {hist.slice(-5).map((v) => (
              <div key={v.n} style={{ flex: 1, maxHeight: 44, display: 'flex', alignItems: 'center', gap: 12, borderBottom: `1px solid ${C.line2}`, paddingLeft: 10, ...(v.best !== null && v.best === bestAll ? { boxShadow: `inset 3px 0 0 ${C.text}` } : {}) }}>
                <span style={{ width: 44, fontWeight: 900, fontSize: 15 }}>{v.n}</span>
                <span style={{ width: 84, ...mono, fontSize: 14, color: v.best !== null && v.best === bestAll ? C.purple : C.text }}>{formatLap(v.best)}</span>
                <span style={{ width: 74, ...mono, fontSize: 14, color: C.muted }}>{v.avg ? formatLap(v.avg).replace(/\d$/, '') : '—'}</span>
                <span style={{ flex: 1, fontSize: 13, color: C.muted, textAlign: 'right', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{v.fb}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div></div>
  );
}
