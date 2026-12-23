import { useEffect, useState } from 'react';
import { ArrowRight, ChevronRight, Flag } from 'lucide-react';
import { useStore } from '../store';
import { formatLap } from '../../shared/f1';
import { useSize } from '../components/useSize';
import { Comparison, useMarks } from '../widgets/timing';
import { MiniStrip, WTower } from '../widgets/race';
import { TrackOutline } from '../components/TrackView';
import { Lights } from '../components/Lights';

export interface Recording { file: string; name: string; bytes: number; modified: number }
export const recordingName = (item: Recording) => item.name.replace(/^\d{4}-\d{2}-\d{2} \d{2}h\d{2} /, '')
  .replace(/ _ /g, ' · ').replace(/_Demo_$/, '· Demo').replace('Contrarrel_gio','Contrarrelógio').replace('Qualifica_o','Qualificação');
export const recordingDate = (item: Recording) => new Date(item.modified).toLocaleString('pt-PT', { dateStyle:'short', timeStyle:'short' });

export function Home() {
  const session = useStore(s => s.snap?.session);
  const lap = useStore(s => s.snap?.lap);
  const link = useStore(s => s.snap?.link);
  const map = useStore(s => s.heavy?.map ?? null);
  const marks = useMarks();
  const [recent, setRecent] = useState<Recording[]>([]);
  useEffect(() => {
    fetch('/api/recordings').then(r => r.json()).then(list => setRecent(list.slice(0,3))).catch(() => setRecent([]));
  }, [link?.recording]);
  const [towerRef, tower] = useSize<HTMLDivElement>(!!session);
  const [chartRef, chart] = useSize<HTMLDivElement>(!!session);
  const heavy = useStore(s => s.heavy);
  const laps = useStore(s => s.snap?.laps);
  const [previous, setPrevious] = useState(false);
  useEffect(() => { setPrevious(false); }, [session?.uid]);
  const [expanded, setExpanded] = useState(false);
  const trace = previous ? heavy?.previous : heavy?.current;
  const last = laps?.find(l => l.n === lap?.previousLap);
  const online = session && link?.receiving;
  const recentList = <section className="recent-runs">
    <header><h2>Sessões recentes</h2><a href="#historico">Histórico <ArrowRight size={16}/></a></header>
    {recent.map(item => <a className="run-link" key={item.file} href={'#historico?file='+encodeURIComponent(item.file)}>
      <Flag size={16}/><strong>{recordingName(item)}</strong><time>{recordingDate(item)}</time><ChevronRight size={17}/></a>)}
    {!recent.length && <p>As voltas gravadas ficam disponíveis aqui para análise.</p>}
  </section>;
  return <div className="home-scroll"><div className="pitwall">
    <header className="meeting">
      {session ? <TrackOutline map={map} w={190} h={120}/> : <Lights loop/>}
      <div><small>{session ? session.name + (online ? '' : ' · Últimos dados') : 'F1 25 · Sem sinal'}</small>
        <h1>{session?.trackName ?? 'À espera do jogo'}</h1></div>
      {session && <div className="meeting-info"><span>{(session.trackLength/1000).toFixed(3)} km</span><span>Pista {session.trackTemp} °C</span></div>}
      <a href={session ? '#painel' : '#definicoes?section=0'}>{session ? 'Abrir painel' : 'Configurar ligação'} <ArrowRight size={20}/></a>
    </header>
    {!session && <ol className="connect">
      <li><b>No F1 25, abre Definições › Telemetria</b><span>Liga a telemetria UDP.</span></li>
      <li><b>Formato 2025, porta {link?.port ?? 20777}</b><span>Com a app no mesmo PC, o endereço é 127.0.0.1.</span></li>
      <li><b>Entra em pista</b><span>O mapa, os setores e os tempos aparecem sozinhos.</span></li>
    </ol>}
    {!online && recentList}
    {session && <div className="session-board">
      <section className="lap-board">
        <div className="timing-line">
          <div><small>Posição</small><b>{lap?.position ? 'P'+lap.position : '—'}</b></div>
          <div><small>Volta</small><b>{lap?.num ?? '—'}{session.kind === 'corrida' && !!session.totalLaps && <em> / {session.totalLaps}</em>}</b></div>
          <div><small>Melhor pessoal</small><b>{formatLap(lap?.bestMs)}</b></div>
          <div><small>Delta {lap?.refLap ? '· V'+lap.refLap : ''}</small><b style={{color:lap?.deltaMs == null ? undefined : lap.deltaMs > 0 ? '#ff555e' : '#20dc84'}}>{lap?.deltaMs == null ? '—' : (lap.deltaMs > 0 ? '+' : '')+(lap.deltaMs/1000).toFixed(3)}</b></div>
        </div>
        <div className="split-line labels"><span>Volta</span><span>Minissetores</span><span>S1</span><span>S2</span><span>S3</span><span>Tempo</span></div>
        {[false,true].map(prev => <button key={String(prev)} disabled={prev && !heavy?.previous} className="split-line" aria-pressed={previous===prev} onClick={()=>setPrevious(prev)}>
          <strong>{prev ? 'Anterior' : 'Atual'}</strong>
          <MiniStrip values={prev ? lap?.previousMini : lap?.miniSectors}/>
          {(prev ? [last?.s1,last?.s2,last?.s3] : lap?.sectorMs ?? [null,null,null]).map((v,i)=><span key={i}>{v ? (v/1000).toFixed(3) : '—'}</span>)}
          <b>{formatLap(prev ? lap?.lastMs : lap?.currentMs)}</b>
        </button>)}
        <div className="chart-options"><button aria-pressed={!expanded} onClick={()=>setExpanded(false)}>Velocidade</button><button aria-pressed={expanded} onClick={()=>setExpanded(true)}>Telemetria completa</button></div>
        <div ref={chartRef} className="lap-plot">{chart.w>0 && <Comparison {...chart} options={{previous,variante:expanded?'':'Só velocidade'}} cur={trace ?? null} reference={heavy?.reference ?? null} lap={previous ? {refLabel:lap?.refLabel ?? 'Referência',lapFraction:1} : lap} length={session.trackLength} marks={marks}/>}</div>
      </section>
      <div ref={towerRef} className="home-tower">{tower.w>0 && <WTower {...tower}/>}</div>
    </div>}
    {online && recentList}
  </div></div>;
}
