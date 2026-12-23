import { ChevronLeft } from 'lucide-react';
import { Home } from './pages/Home';
// Moldura da aplicação: barra superior, barra de bandeiras, páginas, tema por bandeira e voz do rádio.
import { useEffect, useRef, useState } from 'react';
import { useStore } from './store';
import { PROFILE_NAMES } from '../shared/layouts';
import type { FlagState, Settings } from '../shared/types';
import type { SessionKind } from '../shared/f1';
import { C, mono } from './components/common';
import { Grid } from './components/Grid';
import { Intro, Lights } from './components/Lights';
import { formatLap } from '../shared/f1';
import { HistoryPage } from './pages/History';
import { SetupPage } from './pages/Setup';
import { CustomizePage } from './pages/Customize';
import { SettingsPage } from './pages/Settings';

type Page = 'inicio' | 'historico' | 'painel' | 'setup' | 'personalizar' | 'definicoes';
const PAGES: [Page, string][] = [['inicio','Início'], ['painel', 'Painel'], ['historico', 'Histórico'], ['setup', 'Setup'], ['personalizar', 'Personalizar'], ['definicoes', 'Definições']];

const FLAGS: Record<FlagState, { c: string; fg: string; l: string; b: string }> = {
  green: { c: C.green, fg: C.bg, l: 'VERDE', b: 'Verde' },
  yellow: { c: C.yellow, fg: C.bg, l: 'AMARELA', b: 'Amarela' },
  sc: { c: C.yellow, fg: C.bg, l: 'SAFETY CAR', b: 'SC' },
  vsc: { c: C.yellow, fg: C.bg, l: 'VSC', b: 'VSC' },
  red: { c: C.red, fg: '#ffffff', l: 'VERMELHA', b: 'Vermelha' },
  blue: { c: C.blue, fg: C.bg, l: 'AZUL', b: 'Azul' },
  chequered: { c: C.text, fg: C.bg, l: 'XADREZ', b: 'Xadrez' },
};
const SIM_BUTTONS: FlagState[] = ['green', 'yellow', 'sc', 'vsc', 'red'];

function readHash(): Page {
  const h = location.hash.slice(1).split('?')[0] as Page;
  return PAGES.some(([p]) => p === h) ? h : 'inicio';
}

function AppBar({ page, profile, setProfile, auto }: { page: Page; profile: SessionKind; setProfile(p: SessionKind | null): void; auto: boolean }) {
  const link = useStore((s) => s.snap?.link);
  const team = useStore((s) => s.snap?.team);
  const connected = useStore((s) => s.connected);
  const live = link?.source === 'live';
  const dot = !connected ? C.bad : link?.wrongFormat ? C.bad : link?.receiving ? C.green : C.amber;
  const status = !connected ? 'Serviço desligado'
    : link?.source === 'sim' ? 'SIMULAÇÃO'
      : link?.source === 'replay' ? `REPLAY ${Math.round((link.replay?.progress ?? 0) * 100)}%`
        : link?.wrongFormat ? `Formato ${link.wrongFormat} · muda para 2025`
          : link?.receiving ? `UDP 2025 · ${link.hz} Hz` : `À espera · porta ${link?.port ?? 20777}`;
  return (
    <header className="app-bar">
      {page === 'painel' && <a className="back-home" href="#inicio"><ChevronLeft size={17}/>Início</a>}
      {page !== 'painel' && <>
        <a className="brand-link" href="#inicio"><img src="./brand/f1e-mark.svg" width="32" alt="F1 Engineer"/><img src="./brand/f1e-wordmark.svg" width="122" alt=""/></a>
        <nav aria-label="Páginas">{PAGES.map(([key,label]) =>
          <a key={key} href={'#'+key} aria-current={page === key ? 'page' : undefined}>{label}</a>)}</nav>
      </>}
      <div style={{ flex: 1 }} />
      {page === 'painel' && <>
      <span className="lbl12 profile-label">Perfil</span>
      <div className="profiles" role="group" aria-label="Perfil do painel">
        {(Object.keys(PROFILE_NAMES) as SessionKind[]).map((k) => {
          const on = k === profile && page === 'painel';
          return <button key={k} type="button" aria-pressed={on} onClick={() => { setProfile(k); }} style={{ height: 38, padding: '0 16px', fontSize: 14, fontWeight: 700, border: 0, color: on ? C.bg : C.text, background: on ? C.text : 'transparent' }}>{PROFILE_NAMES[k]}</button>;
        })}
      </div>
      <button type="button" onClick={() => setProfile(null)} title="Muda de perfil com o tipo de sessão" aria-pressed={auto} style={{ fontSize: 12, fontWeight: 700, letterSpacing: '.08em', color: auto ? C.green : C.muted, border: `1px solid ${auto ? C.green : C.field}`, padding: '3px 8px', background: 'transparent' }}>Auto</button></>}
      <div style={{ width: 1, height: 28, background: C.line }} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 600, color: live || !connected ? C.text : C.amber }} role="status">
        <i style={{ width: 8, height: 8, borderRadius: '50%', background: dot, display: 'inline-block' }} />{status}
      </div>
      {link?.source === 'replay' && <ReplayControls />}
      {team && <div className="car-number" style={{ fontSize: 14, fontWeight: 600, color: C.muted }}>Carro #{team.number}</div>}
    </header>
  );
}

function ReplayControls() {
  const r = useStore((s) => s.snap?.link.replay);
  const send = useStore((s) => s.send);
  if (!r) return null;
  const b = { height: 30, padding: '0 10px', fontSize: 13, fontWeight: 700, background: 'transparent', border: `1px solid ${C.field}`, color: C.text } as const;
  return (
    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
      <button type="button" style={b} onClick={() => send({ type: 'replay-control', action: r.paused ? 'play' : 'pause' })}>{r.paused ? 'Retomar' : 'Pausa'}</button>
      <input type="range" min={0} max={1000} value={Math.round(r.progress * 1000)} aria-label="Posição da gravação" onChange={(e) => send({ type: 'replay-control', action: 'seek', value: Number(e.target.value) / 1000 })} style={{ width: 140 }} />
      <select aria-label="Velocidade" value={r.speed} onChange={(e) => send({ type: 'replay-control', action: 'speed', value: Number(e.target.value) })} style={{ ...b, padding: '0 4px', background: C.bg }}>
        {[0.5, 1, 2, 4, 8].map((x) => <option key={x} value={x}>{x}×</option>)}
      </select>
    </div>
  );
}

function FlagBar() {
  const session = useStore((s) => s.snap?.session);
  const lap = useStore((s) => s.snap?.lap);
  const send = useStore((s) => s.send);
  const simulation = useStore(s => s.snap?.link.source === 'sim');
  const flag = session?.flag ?? 'green';
  const f = FLAGS[flag];
  const label = flag === 'yellow' && session?.flagSector ? `${f.l} · S${session.flagSector}` : f.l;
  const t = session ? (session.type === 18 ? `VOLTA ${lap?.num ?? '—'}` : session.kind === 'corrida' ? `VOLTA ${lap?.num ?? 0}/${session.totalLaps}` : `${Math.floor(session.timeLeft / 60)}:${String(session.timeLeft % 60).padStart(2, '0')}`) : '';
  return (
    <div className="race-strip" data-flag={flag} style={{ height: 40, flex: 'none', background: C.inner, borderBottom: `1px solid ${C.line}`, display: 'flex', alignItems: 'center', gap: 18, paddingRight: 12 }} role="status" aria-live="polite">
      <div key={label} className="flag-chip" style={{ background: f.c, color: f.fg }}><span>{label}</span></div>
      <span style={{ fontSize: 15, fontWeight: 600, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{session?.flagMessage ?? 'À espera da sessão'}</span>
      <div style={{ flex: 1 }} />
      <span style={{ ...mono, fontSize: 14, color: C.muted, whiteSpace: 'nowrap' }}>{session ? `${session.name.toUpperCase()} · ${t}` : ''}</span>
      <div style={{ width: 1, height: 22, background: C.line }} />
      <strong>{session?.trackName}</strong>
      {simulation && <><span className="lbl">SIMULAR</span>
      {SIM_BUTTONS.map((x) => {
        const on = x === flag;
        return <button key={x} type="button" aria-pressed={on} onClick={() => send({ type: 'simulate-flag', flag: x })} style={{ height: 30, padding: '0 12px', fontSize: 13, fontWeight: 700, border: `1px solid ${FLAGS[x].c}`, background: on ? FLAGS[x].c : 'transparent', color: on ? FLAGS[x].fg : C.text }}>{FLAGS[x].b}</button>;
      })}
      <button className="preview-penalty" onClick={() => send({ type: 'preview-penalty' })}>+5 s</button></>}
    </div>
  );
}

/** Voz do engenheiro: lê as mensagens novas do rádio com a síntese de voz do sistema. */
function useRadioVoice(settings: Settings | null, profileVoice: boolean) {
  const radio = useStore((s) => s.snap?.radio);
  const lap = useStore((s) => s.snap?.lap);
  const last = useRef<number | null>(null);
  useEffect(() => {
    if (!settings?.radio.enabled || !profileVoice) window.speechSynthesis?.cancel();
  }, [settings?.radio.enabled, profileVoice]);
  useEffect(() => {
    if (!radio?.length) return;
    const newest = radio[radio.length - 1].id;
    if (last.current === null) { last.current = newest; return; }
    const fresh = radio.filter((m) => m.id > last.current!);
    last.current = newest;
    if (!settings?.radio.enabled || !profileVoice) return;
    const hotlap = settings.radio.silentOnHotlap && lap?.driverStatus === 1;
    for (const m of fresh) {
      if (m.speak === false || m.kind === 'driver') continue;
      if (hotlap && m.priority < 3) continue;
      const u = new SpeechSynthesisUtterance(m.text);
      u.lang = settings.radio.language === 'pt' ? 'pt-PT' : 'en-GB';
      u.volume = settings.radio.volume / 100;
      u.rate = 1.08;
      const v = speechSynthesis.getVoices().find((x) => x.voiceURI === settings.radio.voice);
      if (v) u.voice = v;
      if (m.priority >= 3) speechSynthesis.cancel();
      speechSynthesis.speak(u);
    }
  }, [radio, settings, profileVoice, lap?.driverStatus]);
}

/** Bip curto quando entra uma bandeira importante. */
function useFlagSound(flag: FlagState, on: boolean) {
  const prev = useRef(flag);
  useEffect(() => {
    if (prev.current === flag) return;
    prev.current = flag;
    if (!on || flag === 'green' || flag === 'blue') return;
    try {
      const ctx = new AudioContext();
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.frequency.value = flag === 'red' ? 520 : 880; g.gain.value = 0.08;
      o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.25);
      o.onended = () => ctx.close();
    } catch { /* sem áudio */ }
  }, [flag, on]);
}

/** Faixa de volta mais rápida, como na transmissão: roxa se for a melhor da sessão, verde se for a tua melhor. */
function LapBanner() {
  const lap = useStore((s) => s.snap?.lap);
  const me = useStore((s) => s.snap?.team);
  const uid = useStore((s) => s.snap?.session?.uid);
  const seen = useRef<string | null>(null);
  const [show, setShow] = useState<{ n: number; ms: number; purple: boolean } | null>(null);
  const best = lap?.bestLapNum && lap.bestMs ? `${uid}/${lap.bestLapNum}/${lap.bestMs}` : null;
  useEffect(() => {
    if (!best || !lap?.bestMs || !lap.bestLapNum) return;
    const [before] = (seen.current ?? '').split('/');
    const first = seen.current === null || before !== String(uid);
    seen.current = best;
    if (first) return;
    setShow({ n: lap.bestLapNum, ms: lap.bestMs, purple: lap.sessionBestLapMs === null || lap.bestMs <= lap.sessionBestLapMs });
    const t = setTimeout(() => setShow(null), 6000);
    return () => clearTimeout(t);
  }, [best]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!show) return null;
  return <aside className="lap-banner" data-purple={show.purple} role="status">
    <i style={{ background: me?.color }} /><b>{show.purple ? 'Volta mais rápida' : 'Melhor volta pessoal'}</b><span>V{show.n}</span><strong>{formatLap(show.ms)}</strong>
  </aside>;
}

export function App() {
  const settings = useStore((s) => s.settings);
  const session = useStore((s) => s.snap?.session);
  const team = useStore((s) => s.snap?.team);
  const connected = useStore((s) => s.connected);
  const saveSettings = useStore((s) => s.saveSettings);
  const [route, setRoute] = useState(location.hash);
  const page = readHash();
  const [manual, setManual] = useState<SessionKind | null>(null);

  useEffect(() => { const f = () => setRoute(location.hash); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);


  const auto = settings?.autoProfile ?? true;
  const sessionProfile = session?.kind ?? 'corrida';
  const profile: SessionKind = auto ? sessionProfile : manual ?? sessionProfile;
  const setProfile = (p: SessionKind | null) => {
    if (p === null) { saveSettings({ autoProfile: !auto }); setManual(null); return; }
    setManual(p);
    if (auto) saveSettings({ autoProfile: false });
  };
  const layout = settings?.layouts[profile];

  const steward = useStore(s => s.snap?.steward);
  const flag = session?.flag ?? 'green';
  const react = settings?.flags.react;
  const reacts = flag === 'green' || flag === 'chequered' ? false : flag === 'yellow' || flag === 'sc' || flag === 'vsc' || flag === 'red' || flag === 'blue' ? react?.[flag] !== false : true;
  const themed = !!settings?.flags.theme && !!layout?.themeOnFlags && reacts && page === 'painel';
  const intensity = settings?.flags.intensity ?? 'frame';
  const fc = FLAGS[flag].c;

  useRadioVoice(settings, layout?.voice ?? true);
  useFlagSound(flag, !!settings?.flags.sound && reacts);

  const accent = !settings || settings.appearance.accent === 'team' ? team?.color ?? C.red : settings.appearance.accent;
  const density = settings?.appearance.density ?? 'normal';
  useEffect(() => { document.documentElement.style.setProperty('--accent', accent); }, [accent]);
  useEffect(() => {
    document.documentElement.style.fontSize = density === 'large' ? '18px' : density === 'compact' ? '15px' : '16px';
    document.body.classList.toggle('no-anim', settings?.appearance.animations === false);
  }, [density, settings?.appearance.animations]);

  return (
    <>
    {settings && <Intro enabled={settings.appearance.animations !== false} />}
    <div className={page === 'painel' ? 'live-view' : 'workspace'} style={{ height: '100%', display: 'flex', flexDirection: 'column', position: 'relative', zoom: density === 'large' ? 1.12 : density === 'compact' ? 0.92 : 1 }}>
      <AppBar page={page} profile={profile} setProfile={setProfile} auto={auto} />
      {page !== 'painel' && page !== 'inicio' && <h1 className="page-name">{PAGES.find(([key]) => key === page)?.[1]}</h1>}
      {!connected && (
        <div role="alert" style={{ height: 32, flex: 'none', background: '#3a1416', color: C.bad, display: 'flex', alignItems: 'center', padding: '0 16px', fontSize: 14, fontWeight: 600 }}>
          Sem ligação ao serviço de telemetria. A tentar de novo…
        </div>
      )}
      {page === 'painel' && (layout?.showFlagBar ?? true) && <FlagBar />}
      {page === 'painel' && steward && <aside key={steward.at} role="alert" className="stewards">
        <img src="./brand/f1e-mark.svg" width="32" alt="F1 Engineer" />
        <strong>COMISSÁRIOS</strong><b>{steward.decision}</b><span>{steward.reason}</span>
      </aside>}
      {page === 'painel' && settings?.appearance.animations !== false && <LapBanner />}
      <main style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        {page === 'inicio' && <Home />}
        {page === 'painel' && layout && !session && <div className="waiting"><Lights loop /><h2>À espera do jogo</h2><p>Entra em pista no F1 25 e o painel arranca sozinho.</p><a href="#definicoes?section=0">Ver ligação</a></div>}
        {page === 'painel' && layout && session && <Grid widgets={layout.widgets} hideHeaders={layout.hideHeaders} />}
        {page === 'painel' && !layout && <div className="empty">A carregar…</div>}
        {page === 'historico' && <HistoryPage key={route} />}
        {page === 'setup' && <SetupPage />}
        {page === 'personalizar' && <CustomizePage initial={profile} />}
        {page === 'definicoes' && <SettingsPage key={route} />}
      </main>
      {themed && intensity !== 'bar' && (
        <div aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', border: `4px solid ${fc}`, ...(intensity === 'full' ? { boxShadow: `inset 0 0 0 4px ${fc}, inset 0 0 160px ${fc}55` } : {}) }} />
      )}
    </div>
    </>
  );
}
