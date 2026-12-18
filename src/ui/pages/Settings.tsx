// Definições: ligação ao jogo, perfis, unidades, aparência, bandeiras, rádio, IA e dados.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useStore } from '../store';
import { PROFILE_NAMES, PROFILE_SESSIONS } from '../../shared/layouts';
import type { Settings, SourceKind } from '../../shared/types';
import type { SessionKind } from '../../shared/f1';
import { C, mono } from '../components/common';

interface Recording { file: string; name: string; bytes: number; modified: number }
interface GameCfg { ok: boolean; file: string | null; message: string }
declare global {
  interface Window { f1e?: { displays(): Promise<{ id: number; label: string }[]>; apply(): void; version: string } }
}

function Section({ visible, title, children, accent }: { visible: boolean; title: string; children: ReactNode; accent?: boolean }) {
  return (
    <section hidden={!visible} className="w" style={{ minHeight: 0, ...(accent ? { borderTop: `3px solid ${C.red}` } : {}) }}>
      <h2>{title}</h2>
      <div className="body scroll">{children}</div>
    </section>
  );
}

const categories = ['Ligação ao jogo', 'Sessões e perfis', 'Unidades e formato', 'Aparência', 'Bandeiras e alertas', 'Rádio e voz', 'Engenheiro IA', 'Perfis e dados'];

export function SettingsPage() {
  const [search, setSearch] = useState('');
  const matching = categories.filter(name => name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  const section = new URLSearchParams(location.hash.split('?')[1]).get('section');
  const category = section === null ? '' : categories[Number(section)];
  const summaries = ['UDP, frequência e origem dos dados', 'Mudança automática de perfil', 'Velocidade, temperatura e delta', 'Monitor, cores e animações', 'Bandeiras e sinais sonoros', 'Idioma, volume e voz local', 'Modelo e respostas do engenheiro', 'Gravações, importação e exportação'];
  const s = useStore((x) => x.settings);
  const link = useStore((x) => x.snap?.link);
  const save = useStore((x) => x.saveSettings);
  const [cfg, setCfg] = useState<GameCfg | null>(null);
  const [busy, setBusy] = useState(false);
  const [recs, setRecs] = useState<Recording[]>([]);
  const [replayFile, setReplayFile] = useState('');
  const [simKind, setSimKind] = useState<SessionKind>('corrida');
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [displays, setDisplays] = useState<{ id: number; label: string }[]>([]);
  const [key, setKey] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const imgRef = useRef<HTMLInputElement>(null);

  const loadRecs = () => fetch('/api/recordings').then((r) => r.json()).then(setRecs).catch(() => setRecs([]));
  useEffect(() => {
    fetch('/api/game-config').then((r) => r.json()).then(setCfg).catch(() => setCfg(null));
    loadRecs();
    const v = () => setVoices(speechSynthesis.getVoices());
    v(); speechSynthesis.addEventListener('voiceschanged', v);
    window.f1e?.displays().then(setDisplays).catch(() => undefined);
    return () => speechSynthesis.removeEventListener('voiceschanged', v);
  }, []);
  useEffect(() => { if (s) setKey(s.ai.apiKey); }, [s?.ai.apiKey]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!s) return <div className="empty">A carregar…</div>;
  const set = <K extends keyof Settings>(k: K, v: Partial<Settings[K]>) => save({ [k]: typeof v === 'object' ? { ...(s[k] as object), ...v } : v } as Partial<Settings>);
  const setSource = async (source: SourceKind, file?: string) => {
    await fetch('/api/source', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ source, file, kind: simKind }) });
  };
  const configure = async () => {
    setBusy(true);
    try { setCfg(await (await fetch('/api/game-config', { method: 'POST' })).json()); } finally { setBusy(false); }
  };
  const receiving = link?.receiving;
  const stColor = link?.wrongFormat ? C.bad : receiving ? C.green : C.amber;
  const stTitle = link?.source === 'sim' ? 'Modo de simulação ativo'
    : link?.source === 'replay' ? 'A reproduzir uma gravação'
      : link?.wrongFormat ? `O jogo está a enviar o formato ${link.wrongFormat}` : receiving ? 'A receber dados do F1 25' : 'À espera de dados do jogo';
  const stSub = link?.wrongFormat ? 'Muda para 2025 nas definições de telemetria do jogo'
    : receiving ? `formato 2025 · ${link?.hz ?? 0} Hz · último pacote há ${link?.lastPacketAgoMs ?? 0} ms`
      : `a ouvir na porta ${s.udp.port} · liga a telemetria UDP no jogo`;
  const totalMB = recs.reduce((a, r) => a + r.bytes, 0) / 1048576;
  const ACCENTS: [string, string][] = [['#e10600', 'Vermelho'], ['#3aa0ff', 'Azul'], ['#00d2be', 'Verde-água']];
  const FLAGS: [keyof Settings['flags']['react'], string, string][] = [['yellow', 'Amarela', C.yellow], ['sc', 'Safety Car', C.yellow], ['vsc', 'VSC', C.yellow], ['red', 'Vermelha', C.red], ['blue', 'Azul', C.blue], ['rain', 'Chuva', '#9ad0ff']];

  return (
    <div className={category ? "form settings-page detail" : "form settings-page directory"}>
      <nav aria-label="Categorias das definições">
        {category && <a className="back-home" href="#definicoes">← Todas as definições</a>}
        <input type="search" aria-label="Procurar categoria" placeholder="Procurar categoria…" value={search} onChange={e => setSearch(e.target.value)} />
        {!matching.length && <span role="status">Sem resultados</span>}
        {matching.map((name) => (
          <button key={name} type="button" aria-pressed={category === name} onClick={() => { location.hash = 'definicoes?section=' + categories.indexOf(name); }}>{name}
            {!category && <small>{summaries[categories.indexOf(name)]}</small>}</button>
        ))}
      </nav>
      <Section visible={category === categories[0]} title={categories[0]}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', background: C.bg, borderLeft: `3px solid ${stColor}` }} role="status">
          <i style={{ width: 10, height: 10, borderRadius: '50%', background: stColor, display: 'inline-block', flex: 'none' }} />
          <div style={{ display: 'flex', flexDirection: 'column' }}><b style={{ fontSize: 14 }}>{stTitle}</b><span style={{ ...mono, fontSize: 12, color: C.muted }}>{stSub}</span></div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 8 }}>
          <label className="fl">IP<input type="text" defaultValue={s.udp.ip} onBlur={(e) => e.target.value !== s.udp.ip && set('udp', { ip: e.target.value.trim() })} /></label>
          <label className="fl">PORTA<input type="number" defaultValue={s.udp.port} onBlur={(e) => { const p = Number(e.target.value); if (p > 1023 && p < 65536 && p !== s.udp.port) set('udp', { port: p }); }} /></label>
        </div>
        <label className="fl">FREQUÊNCIA<select value={s.udp.hz} onChange={(e) => set('udp', { hz: Number(e.target.value) as 60 | 30 | 20 })}><option value={60}>60 Hz</option><option value={30}>30 Hz</option><option value={20}>20 Hz</option></select></label>
        <button type="button" className="btn primary" style={{ height: 40 }} onClick={configure} disabled={busy}>{busy ? 'A configurar…' : 'Configurar o F1 25 automaticamente'}</button>
        {cfg && <span style={{ fontSize: 12, color: cfg.ok ? C.green : C.muted, lineHeight: 1.4 }}>{cfg.message}</span>}
        <div style={{ display: 'flex', gap: 8 }}>
          {link?.source === 'live'
            ? <button type="button" className="btn" style={{ flex: 1, height: 40, fontWeight: 700 }} onClick={() => setSource('sim')}>Usar modo de simulação</button>
            : <button type="button" className="btn" style={{ flex: 1, height: 40, fontWeight: 700 }} onClick={() => setSource('live')}>Voltar ao jogo (ao vivo)</button>}
          <select aria-label="Tipo de sessão simulada" value={simKind} onChange={(e) => setSimKind(e.target.value as SessionKind)} style={{ width: 130 }}>
            {(Object.keys(PROFILE_NAMES) as SessionKind[]).map((k) => <option key={k} value={k}>{PROFILE_NAMES[k]}</option>)}
          </select>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <select aria-label="Gravação para reproduzir" value={replayFile} onChange={(e) => setReplayFile(e.target.value)}>
            <option value="">{recs.length ? 'Escolher gravação…' : 'Sem gravações'}</option>
            {recs.map((r) => <option key={r.file} value={r.file}>{r.name}</option>)}
          </select>
          <button type="button" className="btn" disabled={!replayFile} onClick={() => setSource('replay', replayFile)}>Reproduzir</button>
        </div>
      </Section>

      <Section visible={category === categories[1]} title={categories[1]}>
        <label className="ck"><input type="checkbox" checked={s.autoProfile} onChange={(e) => save({ autoProfile: e.target.checked })} />Mudar de perfil com o tipo de sessão</label>
        {(Object.keys(PROFILE_SESSIONS) as SessionKind[]).flatMap((k) => PROFILE_SESSIONS[k].map((sess) => (
          <div key={sess} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, alignItems: 'center', minHeight: 24 }}>
            <span style={{ fontSize: 14, fontWeight: 600 }}>{sess}</span><span style={{ fontSize: 14, color: C.muted }}>{PROFILE_NAMES[k]}</span>
          </div>
        )))}
        <span style={{ fontSize: 13, color: C.muted, lineHeight: 1.4 }}>Em Personalizar editas o layout de cada perfil.</span>
      </Section>

      <Section visible={category === categories[2]} title={categories[2]}>
        <label className="fl">VELOCIDADE<select value={s.units.speed} onChange={(e) => set('units', { speed: e.target.value as 'kmh' })}><option value="kmh">km/h</option><option value="mph">mph</option></select></label>
        <label className="fl">TEMPERATURA<select value={s.units.temp} onChange={(e) => set('units', { temp: e.target.value as 'c' })}><option value="c">°C</option><option value="f">°F</option></select></label>
        <label className="fl">PRESSÃO DOS PNEUS<select value={s.units.pressure} onChange={(e) => set('units', { pressure: e.target.value as 'psi' })}><option value="psi">psi</option><option value="bar">bar</option></select></label>
        <label className="fl">COMBUSTÍVEL<select value={s.units.fuel} onChange={(e) => set('units', { fuel: e.target.value as 'kg' })}><option value="kg">kg e voltas de margem</option><option value="laps">Só voltas</option></select></label>
        <label className="fl">DELTA DE REFERÊNCIA<select value={s.deltaRef} onChange={(e) => save({ deltaRef: e.target.value as Settings['deltaRef'] })}><option value="best">Automático · stint na corrida, sessão nos restantes modos</option><option value="stint">Melhor do stint atual</option><option value="session">Melhor volta da sessão</option><option value="previous">Volta anterior</option><option value="alltime">Melhor volta de sempre nesta pista</option></select></label>
        <label className="fl">PERDA NO PIT (ESTIMATIVA INICIAL, s)<input type="number" step="0.1" defaultValue={s.pitLossS} onBlur={(e) => { const v = Number(e.target.value); if (v > 5 && v < 60) save({ pitLossS: v }); }} /></label>
      </Section>

      <Section visible={category === categories[3]} title={categories[3]}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span className="fl">COR DE DESTAQUE</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" aria-pressed={s.appearance.accent === 'team'} onClick={() => set('appearance', { accent: 'team' })} style={{ flex: 1, height: 40, border: s.appearance.accent === 'team' ? `2px solid ${C.text}` : `1px solid ${C.field}`, background: C.bg, color: C.text, fontSize: 13, fontWeight: 700 }}>Equipa detetada</button>
            {ACCENTS.map(([c, l]) => <button key={c} type="button" aria-label={l} aria-pressed={s.appearance.accent === c} onClick={() => set('appearance', { accent: c })} style={{ width: 40, height: 40, border: s.appearance.accent === c ? `2px solid ${C.text}` : `1px solid ${C.field}`, background: c }} />)}
          </div>
        </div>
        <label className="fl">DENSIDADE<select value={s.appearance.density} onChange={(e) => set('appearance', { density: e.target.value as 'normal' })}><option value="normal">Normal</option><option value="compact">Compacta</option><option value="large">Grande (ler de longe)</option></select></label>
        {displays.length > 0 && (
          <label className="fl">MONITOR<select value={s.appearance.display} onChange={(e) => { set('appearance', { display: Number(e.target.value) }).then(() => window.f1e?.apply()); }}>
            {displays.map((d, i) => <option key={d.id} value={i}>{d.label}</option>)}
          </select></label>
        )}
        <label className="ck"><input type="checkbox" checked={s.appearance.fullscreen} onChange={(e) => set('appearance', { fullscreen: e.target.checked }).then(() => window.f1e?.apply())} />Abrir em ecrã inteiro</label>
        <label className="ck"><input type="checkbox" checked={s.appearance.animations} onChange={(e) => set('appearance', { animations: e.target.checked })} />Animações dos gráficos</label>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span className="fl">IMAGEM DO CARRO (OPCIONAL)</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn" style={{ flex: 1 }} onClick={() => imgRef.current?.click()}>{s.appearance.carImage ? 'Trocar imagem' : 'Escolher imagem'}</button>
            {s.appearance.carImage && <button type="button" className="btn" onClick={() => set('appearance', { carImage: '' })}>Remover</button>}
          </div>
          <input ref={imgRef} type="file" accept="image/png,image/webp,image/jpeg" hidden onChange={(e) => {
            const f = e.target.files?.[0]; e.target.value = '';
            if (!f) return;
            if (f.size > 1_500_000) { alert('A imagem tem de ter menos de 1,5 MB.'); return; }
            const r = new FileReader(); r.onload = () => set('appearance', { carImage: String(r.result) }); r.readAsDataURL(f);
          }} />
          <span style={{ fontSize: 12, color: C.muted }}>Vista de cima, com o carro na vertical. Substitui o desenho nos widgets de pneus e danos.</span>
        </div>
      </Section>

      <Section visible={category === categories[4]} title={categories[4]}>
        <label className="ck"><input type="checkbox" checked={s.flags.theme} onChange={(e) => set('flags', { theme: e.target.checked })} />O tema muda com as bandeiras</label>
        <label className="fl">INTENSIDADE<select value={s.flags.intensity} onChange={(e) => set('flags', { intensity: e.target.value as 'frame' })}><option value="frame">Moldura e barra</option><option value="bar">Só a barra</option><option value="full">Ecrã inteiro</option></select></label>
        <span className="fl">REAGIR A</span>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 8 }}>
          {FLAGS.map(([k, l, c]) => <label key={k} className="ck" style={{ gap: 8 }}><input type="checkbox" checked={s.flags.react[k]} onChange={(e) => set('flags', { react: { ...s.flags.react, [k]: e.target.checked } })} /><i style={{ width: 10, height: 10, background: c, display: 'inline-block' }} />{l}</label>)}
        </div>
        <label className="ck"><input type="checkbox" checked={s.flags.sound} onChange={(e) => set('flags', { sound: e.target.checked })} />Som de alerta</label>
      </Section>

      <Section visible={category === categories[5]} title={categories[5]}>
        <label className="ck"><input type="checkbox" checked={s.radio.enabled} onChange={(e) => set('radio', { enabled: e.target.checked })} />Engenheiro fala por voz</label>
        <label className="fl">VOZ DO ENGENHEIRO<select value={s.radio.voice} onChange={(e) => set('radio', { voice: e.target.value })}>
          <option value="">Automática (voz do sistema)</option>
          {voices.filter((v) => v.lang.startsWith(s.radio.language)).map((v) => <option key={v.voiceURI} value={v.voiceURI}>{v.name}</option>)}
        </select></label>
        <label className="fl">IDIOMA<select value={s.radio.language} onChange={(e) => set('radio', { language: e.target.value as 'pt' })}><option value="pt">Português</option><option value="en">Inglês</option></select></label>
        <label className="fl">VOLUME · {s.radio.volume}%<input type="range" min={0} max={100} value={s.radio.volume} onChange={(e) => set('radio', { volume: Number(e.target.value) })} /></label>
        <label className="ck"><input type="checkbox" checked={s.radio.silentOnHotlap} onChange={(e) => set('radio', { silentOnHotlap: e.target.checked })} />Silêncio durante a volta lançada</label>
        <button type="button" className="btn" onClick={() => { const u = new SpeechSynthesisUtterance(s.radio.language === 'pt' ? 'Rádio a funcionar. Boa sorte.' : 'Radio check. Good luck.'); u.volume = s.radio.volume / 100; const v = voices.find((x) => x.voiceURI === s.radio.voice); if (v) u.voice = v; u.lang = s.radio.language === 'pt' ? 'pt-PT' : 'en-GB'; speechSynthesis.speak(u); }}>Testar voz</button>
      </Section>

      <Section visible={category === categories[6]} title={categories[6]} accent>
        <label className="fl">MODO<select value={s.ai.mode} onChange={(e) => set('ai', { mode: e.target.value as 'local' })}><option value="local">Só local (sem internet)</option><option value="cloud">Local e modelo na nuvem</option></select></label>
        {s.ai.mode === 'cloud' && <>
          <label className="fl">CHAVE DA API ANTHROPIC<input type="password" autoComplete="off" value={key} placeholder="sk-ant-… (opcional se já tiveres sessão iniciada)" onChange={(e) => setKey(e.target.value)} onBlur={() => key !== s.ai.apiKey && set('ai', { apiKey: key.trim() })} /></label>
          <label className="fl">MODELO<input type="text" defaultValue={s.ai.model} onBlur={(e) => e.target.value.trim() && e.target.value !== s.ai.model && set('ai', { model: e.target.value.trim() })} /></label>
        </>}
        <label className="fl">QUANTO FALA EM CORRIDA<select value={s.ai.verbosity} onChange={(e) => set('ai', { verbosity: e.target.value as 'min' })}><option value="min">Só o essencial</option><option value="normal">Normal</option><option value="detail">Detalhado</option></select></label>
        <label className="ck"><input type="checkbox" checked={s.ai.shareSetup} onChange={(e) => set('ai', { shareSetup: e.target.checked })} />Partilhar setup com o modelo</label>
        <label className="ck"><input type="checkbox" checked={s.ai.setupProposals} onChange={(e) => set('ai', { setupProposals: e.target.checked })} />Propostas de setup em treinos</label>
        <p style={{ margin: 0, fontSize: 13, lineHeight: 1.4, color: C.muted }}>Os números vêm sempre da telemetria e são calculados pela app. A IA interpreta e sugere: nunca inventa valores. A chave fica só neste PC.</p>
      </Section>

      <Section visible={category === categories[7]} title={categories[7]}>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn" style={{ flex: 1, height: 40, fontWeight: 700 }} onClick={() => {
            const blob = new Blob([JSON.stringify({ app: 'f1-engineer', layouts: s.layouts }, null, 2)], { type: 'application/json' });
            const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'f1-engineer-perfis.json'; a.click();
          }}>Exportar perfis</button>
          <button type="button" className="btn" style={{ flex: 1, height: 40, fontWeight: 700 }} onClick={() => fileRef.current?.click()}>Importar</button>
          <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={async (e) => {
            const f = e.target.files?.[0]; e.target.value = '';
            if (!f) return;
            try { const j = JSON.parse(await f.text()); const L = j.layouts ?? j; if (!L.corrida?.widgets) throw new Error(); await save({ layouts: { ...s.layouts, ...L } }); } catch { alert('Ficheiro de perfis inválido.'); }
          }} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, padding: '10px 12px', background: C.bg }}>
          <span style={{ fontSize: 14, fontWeight: 600 }}>Gravações de sessões</span>
          <span style={{ ...mono, fontSize: 12, color: C.muted }}>{recs.length} {recs.length === 1 ? 'sessão' : 'sessões'} · {totalMB.toFixed(totalMB < 10 ? 1 : 0)} MB{link?.recording ? ' · a gravar' : ''}</span>
        </div>
        <label className="ck"><input type="checkbox" checked={s.data.saveTelemetry} onChange={(e) => set('data', { saveTelemetry: e.target.checked })} />Gravar a telemetria de cada sessão</label>
        <button type="button" className="btn danger" style={{ height: 40 }} disabled={!recs.length} onClick={async () => {
          if (!confirm(`Apagar ${recs.length} gravações (${totalMB.toFixed(1)} MB)? Não é possível desfazer.`)) return;
          await fetch('/api/recordings', { method: 'DELETE' }); loadRecs();
        }}>Apagar gravações</button>
        <span style={{ marginTop: 'auto', fontSize: 12, color: C.muted }}>F1 Engineer {window.f1e?.version ?? '1.0'} · dados guardados neste PC</span>
      </Section>
    </div>
  );
}
