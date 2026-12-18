// Moldura da aplicação: barra superior, barra de bandeiras, páginas, tema por bandeira e voz do rádio.
import { useEffect, useRef, useState } from 'react';
import { useStore } from './store';
import { PROFILE_NAMES } from '../shared/layouts';
import type { FlagState, Settings } from '../shared/types';
import type { SessionKind } from '../shared/f1';
import { C, mono } from './components/common';
import { Grid } from './components/Grid';
import { HistoryPage } from './pages/History';
import { SetupPage } from './pages/Setup';
import { CustomizePage } from './pages/Customize';
import { SettingsPage } from './pages/Settings';

type Page = 'historico' | 'painel' | 'setup' | 'personalizar' | 'definicoes';
const PAGES: [Page, string][] = [['painel', 'Painel'], ['historico', 'Histórico'], ['setup', 'Setup'], ['personalizar', 'Personalizar'], ['definicoes', 'Definições']];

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
  const h = location.hash.replace('#', '') as Page;
  return PAGES.some(([p]) => p === h) ? h : 'painel';
}

function AppBar({ page, setPage, profile, setProfile, auto }: { page: Page; setPage(p: Page): void; profile: SessionKind; setProfile(p: SessionKind | null): void; auto: boolean }) {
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
      <div style={{ height: 56, display: 'flex', alignItems: 'center', gap: 11, padding: '0 22px', borderRight: `1px solid ${C.line}` }} aria-label="F1 Engineer" role="img">
        <img src="./brand/f1e-mark.svg" alt="" width={30} height={30} />
        <img src="./brand/f1e-wordmark.svg" alt="" height={17} style={{ width: 'auto' }} />
      </div>
      <nav style={{ display: 'flex', height: 56 }} aria-label="Páginas">
        {PAGES.map(([p, l]) => {
          const on = p === page;
          return <a key={p} href={`#${p}`} aria-current={on ? 'page' : undefined} onClick={(e) => { e.preventDefault(); setPage(p); }}>{l}</a>;
        })}
      </nav>
      <div style={{ flex: 1 }} />
      {page === 'painel' && <>
      <span className="lbl12 profile-label">Perfil</span>
      <div className="profiles" role="group" aria-label="Perfil do painel">
        {(Object.keys(PROFILE_NAMES) as SessionKind[]).map((k) => {
          const on = k === profile && page === 'painel';
          return <button key={k} type="button" aria-pressed={on} onClick={() => { setProfile(k); setPage('painel'); }} style={{ height: 38, padding: '0 16px', fontSize: 14, fontWeight: 700, border: 0, color: on ? C.bg : C.text, background: on ? C.text : 'transparent' }}>{PROFILE_NAMES[k]}</button>;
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
      <div style={{ height: 40, width: 200, flex: 'none', display: 'flex', alignItems: 'center', paddingLeft: 22, background: f.c, color: f.fg, fontWeight: 900, fontSize: 15, letterSpacing: '.08em' }}>{label}</div>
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

export function App() {
  const settings = useStore((s) => s.settings);
  const session = useStore((s) => s.snap?.session);
  const team = useStore((s) => s.snap?.team);
  const connected = useStore((s) => s.connected);
  const saveSettings = useStore((s) => s.saveSettings);
  const [page, setPageState] = useState<Page>(readHash);
  const [manual, setManual] = useState<SessionKind | null>(null);

  useEffect(() => { const f = () => setPageState(readHash()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  const setPage = (p: Page) => { location.hash = p; setPageState(p); };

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
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', position: 'relative', zoom: density === 'large' ? 1.12 : density === 'compact' ? 0.92 : 1 }}>
      <AppBar page={page} setPage={setPage} profile={profile} setProfile={setProfile} auto={auto} />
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
      <main style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        {page === 'painel' && layout && <Grid widgets={layout.widgets} hideHeaders={layout.hideHeaders} />}
        {page === 'painel' && !layout && <div className="empty">A carregar…</div>}
        {page === 'historico' && <HistoryPage />}
        {page === 'setup' && <SetupPage />}
        {page === 'personalizar' && <CustomizePage initial={profile} />}
        {page === 'definicoes' && <SettingsPage />}
      </main>
      {themed && intensity !== 'bar' && (
        <div aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', border: `4px solid ${fc}`, ...(intensity === 'full' ? { boxShadow: `inset 0 0 0 4px ${fc}, inset 0 0 160px ${fc}55` } : {}) }} />
      )}
    </div>
  );
}
