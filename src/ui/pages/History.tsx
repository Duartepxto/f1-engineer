import { driverState } from '../classification';
import { ArrowLeft, ChevronRight, Flag, Search } from 'lucide-react';
import { recordingDate, recordingName } from './Home';
import { useEffect, useRef, useState } from 'react';
import { MINI_COUNT } from '../../shared/types';
import { compound, formatLap } from '../../shared/f1';
import type { Review, ReviewLap } from '../../shared/types';
import { useStore } from '../store';
import { Comparison } from '../widgets/timing';
import { MiniStrip, MS_COLOR, useGeo } from '../widgets/race';

interface FileInfo { file: string; name: string; bytes: number; modified: number }

function MiniAnalysis({ data, row, select }: { data: Review; row: ReviewLap; select(n: number): void }) {
  const clean = data.laps.filter(l => l.trace.valid && !l.partial && !l.mini.includes('invalid'));
  const fastest = Array.from({ length: MINI_COUNT }, (_, i) => {
    let source: ReviewLap | undefined;
    for (const lap of clean) {
      const ms = lap.times[i];
      if (ms && ms < (source?.times[i] ?? Infinity)) source = lap;
    }
    return source;
  });
  const ideal = fastest.every(Boolean) ? fastest.reduce((sum, lap, i) => sum + (lap?.times[i] ?? 0), 0) : null;
  const seconds = (ms: number) => (ms / 1000).toFixed(3);
  return <section className="w">
    <div className="wh"><span>V{row.trace.lap} · {compound(row.compound).name} · {row.age} voltas</span>
      <span title="Soma dos 24 melhores tempos pessoais em voltas válidas">Volta ideal · {formatLap(ideal)}</span>
    </div>
    <div className="field-table">
      <table aria-label="Melhores minissetores pessoais">
        <thead><tr><th>Mini</th><th>Distância</th><th>V{row.trace.lap} (s)</th><th>Melhor (s)</th><th>Δ (s)</th><th>Ver volta</th></tr></thead>
        <tbody>{fastest.map((lap, i) => {
          const time = row.times[i];
          const best = lap?.times[i];
          const length = data.session?.trackLength;
          return <tr key={i}>
            <td>M{i+1}</td><td>{length ? Math.round(length * (i+1) / MINI_COUNT) + ' m' : '—'}</td>
            <td>{time ? seconds(time) : '—'}</td><td>{best ? seconds(best) : '—'}</td>
            <td>{time && best ? (time > best ? '+' : '') + seconds(time-best) : '—'}</td>
            <td>{lap ? <button onClick={() => select(lap.trace.lap)}>V{lap.trace.lap}</button> : '—'}</td>
          </tr>;
        })}</tbody>
      </table>
    </div>
  </section>;
}

function LapDetail({ data, row, best }: { data: Review; row: ReviewLap; best?: ReviewLap }) {
  const geo = useGeo(data.map);
  const area = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setSize({ w: entry.contentRect.width, h: entry.contentRect.height }));
    observer.observe(area.current!);
    return () => observer.disconnect();
  }, []);
  const ref = best && best !== row ? best.trace : null;
  const diff = row.trace.timeMs && ref?.timeMs ? (row.trace.timeMs - ref.timeMs) / 1000 : null;
  return <div className="review-detail">
    <div className="review-top">
      <section className="w">
        <div className="wh"><span>MAPA · MINISSETORES</span><span>{data.session?.trackName}</span></div>
        <MiniStrip values={row.mini} />
        {geo ? <svg viewBox={geo.vb} style={{ flex: 1, minHeight: 0, margin: 8 }} aria-label="Mapa da volta">
          <path d={geo.d} stroke="#49495d" strokeWidth={geo.stroke * 1.3} fill="none" />
          {data.map?.complete && row.mini.map((m, i) => m && m !== 'current' &&
            <path key={i} d={geo.d} pathLength={row.mini.length} strokeDasharray={`1 ${row.mini.length - 1}`} strokeDashoffset={-i} stroke={MS_COLOR[m]} strokeWidth={geo.stroke} fill="none" />)}
        </svg> : <div className="empty">Sem coordenadas suficientes.</div>}
        <div className="mini-key"><span>Referência</span><span style={{color: "var(--purple)"}}>Sessão</span><span>Melhor pessoal</span><span>Mais lento</span><span>Inválida / boxes</span></div>
      </section>
      <section className="w">
        <div className="wh"><span>VOLTA {row.trace.lap}</span><span>{row.partial ? 'DADOS PARCIAIS' : !row.trace.valid ? 'INVÁLIDA' : row === best ? 'MELHOR VOLTA' : 'VÁLIDA'}</span></div>
        <div className="review-time">
          <strong>{formatLap(row.trace.timeMs)}</strong>
          <span>{diff !== null ? `${diff > 0 ? '+' : ''}${diff.toFixed(3)} s vs V${ref?.lap}` : row.partial ? 'Telemetria incompleta' : 'Tempo de volta'}</span>
        </div>
        <div className="review-splits">{[0,1,2].map(i => <div key={i}>S{i+1}<b>{row.sectors[i] ? (row.sectors[i] / 1000).toFixed(3) : '—'}</b></div>)}</div>
      </section>
    </div>
    <div ref={area} style={{ minHeight: 0 }}>
      {size.w > 0 && <Comparison key={row.trace.lap} {...size} cur={row.trace} reference={ref} length={data.session?.trackLength ?? data.map?.length ?? 0} />}
    </div>
  </div>;
}

export function HistoryPage() {
  const save = useStore(s => s.settings?.data.saveTelemetry);
  const recording = useStore(s => s.snap?.link.recording);
  const [files, setFiles] = useState<FileInfo[]>([]);
  const file = new URLSearchParams(location.hash.split('?')[1]).get('file');
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('Todas');
  const [refresh, setRefresh] = useState(0);
  const [data, setData] = useState<Review | null>(null);
  const [view, setView] = useState('Telemetria');
  const [num, setNum] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    async function read() {
      setLoading(true);
      setError('');
      setData(null);
      const response = await fetch('/api/recordings', { signal });
      if (!response.ok) throw Error();
      const list: FileInfo[] = await response.json();
      setFiles(list);
      const selected = list.find(r => r.file === file);
      if (!selected) return;
      const result = await fetch('/api/review?file=' + encodeURIComponent(selected.file), { signal });
      if (!result.ok) throw Error();
      const review: Review = await result.json();
      setNum(review.laps.findLast(l => !l.partial)?.trace.lap ?? review.laps[0]?.trace.lap ?? 0);
      setData(review);
    }
    read().catch(() => { if (!signal.aborted) setError('Não foi possível ler a gravação.'); })
      .finally(() => { if (!signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [file, refresh]);
  const best = data?.laps.filter(l => !l.partial && l.trace.valid && l.trace.timeMs).sort((a,b) => a.trace.timeMs! - b.trace.timeMs!)[0];
  const row = data?.laps.find(l => l.trace.lap === num);
  useEffect(() => {
    document.querySelector('.review-list [aria-pressed=true]')?.scrollIntoView({ block: 'nearest' });
  }, [row]);
  const current = files.find(r => r.file === file) ?? files[0];
  if (!file) {
    const matches = files.filter(item => {
      const title = recordingName(item).toLowerCase();
      return title.includes(query.toLowerCase().trim()) && (kind === 'Todas' || title.includes(kind.toLowerCase()));
    });
    return <div className="library">
      <div className="library-tools">
        <label><Search size={18}/><input aria-label="Pesquisar sessões" type="search" placeholder="Pesquisar pista ou sessão" value={query} onChange={e => setQuery(e.target.value)}/></label>
        <div className="segments">{['Todas','Corrida','Qualificação','Treino','Contrarrelógio'].map(k =>
          <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>{k}</button>)}</div>
      </div>
      <div className="library-summary">{files.length} sessões · {save ? 'Gravação automática ativa' : 'Gravação desligada'}</div>
      <div className="library-list">
        {matches.map(item => <a key={item.file} href={'#historico?file='+encodeURIComponent(item.file)}>
          <Flag size={19}/><strong>{recordingName(item)}</strong><span>{recordingDate(item)}</span>
          <span>{(item.bytes/1e6).toFixed(1)} MB</span><ChevronRight size={18}/>
        </a>)}
        {!matches.length && <div className="empty">{loading ? 'A carregar…' : error || (files.length ? 'Sem resultados para estes filtros.' : 'Ainda não há sessões gravadas.')}</div>}
      </div>
    </div>;
  }
  const latest = view === 'Resultado' || !row;
  const field = (latest ? data?.field : data?.standings[num] ?? data?.field) ?? [];
  const final = field.some(car => car.points != null);
  const table = data && <section className="w">
        <div className="wh"><span>{final ? 'Classificação final' : !latest && data.standings[num] ? `Ao concluir a volta ${num}` : 'Último registo da sessão'}</span><span>{data.session?.trackName}</span></div>
        <div className="field-table">
          <table aria-label="Classificação da sessão">
            <thead><tr>{['P','Piloto','Estado','Volta','Líder','Última','Melhor','Boxes','Pen.','Pts'].map(label => <th key={label}>{label}</th>)}</tr></thead>
            <tbody>{(field).map(car => <tr key={car.idx} data-player={car.isPlayer}>
              <td>{car.pos}</td><td><strong style={{ borderColor: car.color }}>{car.name || car.code}</strong></td>
              <td title={driverState(car).label}>{driverState(car).code || "Em pista"}</td><td>{car.lap}</td><td>{car.pos === 1 || car.gapLeaderMs == null ? '—' : '+' + (car.gapLeaderMs / 1000).toFixed(3)}</td>
              <td>{formatLap(car.lastLapMs)}</td><td>{formatLap(car.bestLapMs)}</td>
              <td>{car.numPitStops}</td><td>{car.penaltiesSec ? car.penaltiesSec + ' s' : '—'}</td><td>{car.points ?? '—'}</td>
            </tr>)}</tbody>
          </table>
          {!(field).length && <div className="empty">Sem classificação nesta gravação.</div>}
        </div>
      </section>;
  return <div className="history-page">
    <div className="history-toolbar">
      <a href="#historico" className="back-home"><ArrowLeft size={17}/>Sessões</a>
      <strong>{current && recordingName(current)}</strong>
      <div className="review-tabs">
        {['Telemetria','Minissetores','Classificação','Resultado'].map(name =>
          <button key={name} aria-pressed={view === name} onClick={() => setView(name)}>{name}</button>)}
      </div>
      <button onClick={() => setRefresh(x => x+1)}>Atualizar</button>
      <span>{!save ? 'Gravação desligada' : recording ? 'Gravação aberta' : 'Gravação automática ativa'}</span>
    </div>
    {latest && data && (row || field.length) ? table : row && data ? <div className="review-grid">
      <section className="w">
        <div className="wh"><span>VOLTAS</span><span>{data.laps.length} REGISTOS</span></div>
        <div className="review-list">
          {data.laps.map(l => <button key={l.trace.lap} aria-pressed={l === row} onClick={() => setNum(l.trace.lap)}>
            <span>V{l.trace.lap}</span><b>{formatLap(l.trace.timeMs)}</b>
            <small>{l.partial ? 'Parcial' : !l.trace.valid ? 'Inválida' : l === best ? 'Melhor' : ''}</small>
            <MiniStrip values={l.mini} />
          </button>)}
        </div>
      </section>
      {view === 'Minissetores' ? <MiniAnalysis data={data} row={row} select={setNum} /> : view === 'Classificação' ? table : <LapDetail data={data} row={row} best={best} />}
    </div> : <div className="empty" role="status">{loading ? 'A reconstruir voltas e telemetria…' : error || (files.length ? 'Esta gravação não tem voltas com telemetria. Escolhe outra sessão na lista acima.' : save ? 'As sessões aparecem aqui quando o jogo enviar telemetria.' : 'Ativa a gravação de telemetria nas Definições.')}</div>}
  </div>;
}
