// Widgets do carro: pneus, travões, energia, combustível, motor, danos e dinâmica.
import { useStore, useUnits, EMPTY } from '../store';
import { compound, ACTUAL_COMPOUNDS, ERS_MODE, FUEL_MIX } from '../../shared/f1';
import {
  Panel, Empty, ChartPanel, C, mono, WHEEL_COLORS, WHEEL_NAMES, tyreHeat, brakeHeat, wearColor, damageColor, damageTint,
  kmLabels, yBand, channelSeries, type WidgetProps, type SideCell, type Band,
} from '../components/common';
import { CarTop } from '../components/CarTop';
import { Tyre } from '../components/Tyre';

const avg = (a: number[]) => a.reduce((s, x) => s + x, 0) / (a.length || 1);

// ---------- Pneus e travões ----------
export function WTyres({ w, h, options, hideHeader }: WidgetProps) {
  const car = useStore((s) => s.snap?.car);
  const img = useStore((s) => s.settings?.appearance.carImage ?? '');
  const units = useUnits();
  const full = options?.variante !== 'Compacto';
  if (!car) return <Panel w={w} h={h} title="PNEUS E TRAVÕES" hideHeader={hideHeader}><Empty>À espera da telemetria do carro.</Empty></Panel>;
  const c = compound(car.compoundVisual);
  const roomy = w >= 480, tall = h >= 340;
  const names = roomy ? ['Diant. esq.', 'Diant. dir.', 'Tras. esq.', 'Tras. dir.'] : WHEEL_NAMES;
  const cols = car.tyreSurface.map(tyreHeat);
  const carH = Math.max(120, h - 30 - 34 - 14);
  const carW = Math.max(70, Math.min(180, Math.round((carH * 208) / 562), Math.round(w * 0.28)));
  return (
    <Panel w={w} h={h} title="PNEUS E TRAVÕES" right={`Janela ${units.temp(85)}–${units.temp(105)} ${units.tempUnit}`} hideHeader={hideHeader}>
      <div style={{ height: 34, flex: 'none', display: 'flex', alignItems: 'center', gap: 10, padding: '0 14px', fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden' }}>
        <Tyre visual={car.compoundVisual} />
        <span>{c.name} {ACTUAL_COMPOUNDS[car.compoundActual] ?? ''} · {car.tyreAge} {car.tyreAge === 1 ? 'volta' : 'voltas'}</span>
        <span style={{ marginLeft: 'auto', color: C.muted }}>Desgaste médio <b style={{ color: C.text, ...mono }}>{Math.round(avg(car.tyreWear))}%</b></span>
      </div>
      <div style={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: `minmax(0,1fr) ${carW}px minmax(0,1fr)`, gridTemplateRows: 'repeat(2,minmax(0,1fr))', gap: '8px 12px', padding: '2px 12px 12px' }}>
        <div style={{ gridColumn: 2, gridRow: '1 / span 2', display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 0 }}>
          <CarTop w={carW} h={carH} img={img} engine={car.engineTemp > 0 ? units.temp(car.engineTemp) + "°" : undefined} tfl={cols[0]} tfr={cols[1]} trl={cols[2]} trr={cols[3]} />
        </div>
        {[0, 1, 2, 3].map((i) => {
          const left = i % 2 === 0;
          const surf = car.tyreSurface[i];
          const wear = car.tyreWear[i];
          return (
            <div key={i} style={{
              gridColumn: left ? 1 : 3, gridRow: i < 2 ? 1 : 2, background: C.inner, [left ? 'borderRight' : 'borderLeft']: `4px solid ${cols[i]}`,
              padding: tall ? '8px 12px' : '4px 10px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minHeight: 0, minWidth: 0, overflow: 'hidden', whiteSpace: 'nowrap',
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 700, color: C.muted }}>
                <span>{names[i]}</span><span style={{ ...mono, letterSpacing: 0, color: C.text }}>{units.pressure(car.tyrePressure[i])}{roomy && ` ${units.pressureUnit}`}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                <span style={{ ...mono, fontSize: Math.min(34, w / 16), fontWeight: 700, lineHeight: 1, color: cols[i] }}>{units.temp(surf)}°</span>
                {roomy && <span style={{ fontSize: 12, color: C.muted }}>superfície</span>}
              </div>
              {full && (roomy || tall) && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: C.muted, gap: 6, flexWrap: 'wrap' }}>
                  <span>Núcleo <b style={{ ...mono, color: C.text }}>{units.temp(car.tyreInner[i])}°</b></span>
                  <span>Travão <b style={{ ...mono, color: brakeHeat(car.brakeTemp[i]) }}>{units.temp(car.brakeTemp[i])}°</b></span>
                </div>
              )}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{ flex: 1, height: 6, background: C.line }}><div style={{ height: 6, width: `${Math.min(100, wear)}%`, background: wearColor(wear) }} /></div>
                <span style={{ ...mono, fontSize: 13 }}>{Math.round(wear)}%</span>
              </div>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

// ---------- Desgaste dos pneus ----------
export function WTyreWear({ w, h, options, hideHeader }: WidgetProps) {
  const hist = useStore((s) => s.heavy?.wearHistory ?? EMPTY);
  const car = useStore((s) => s.snap?.car);
  const stints = useStore((s) => s.snap?.stints ?? EMPTY);
  const session = useStore((s) => s.snap?.session);
  const lapNum = useStore((s) => s.snap?.lap?.num ?? 1);
  const numbersOnly = options?.variante === 'Só números';
  const stint = stints[stints.length - 1];
  const start = stint?.startLap ?? 1;
  const c = compound(car?.compoundVisual ?? 0);
  // pontos (volta do stint, desgaste) por roda, incluindo o valor atual
  const pts = [0, 1, 2, 3].map((i) => {
    const a: [number, number][] = [[0, hist[0] && hist[0].lap - start <= 1 ? 0 : hist[0]?.wear[i] ?? 0]];
    for (const p of hist) a.push([p.lap - start + 1, p.wear[i]]);
    if (car) a.push([lapNum - start + (useStore.getState().snap?.lap?.lapFraction ?? 0), car.tyreWear[i]]);
    return a;
  });
  const rate = pts.map((a) => {
    const tail = a.slice(-6);
    if (tail.length < 2) return 0;
    const dx = tail[tail.length - 1][0] - tail[0][0];
    return dx > 0 ? (tail[tail.length - 1][1] - tail[0][1]) / dx : 0;
  });
  const nowL = pts[0][pts[0].length - 1][0];
  const total = session?.totalLaps || lapNum + 20;
  const lim = pts.map((a, i) => (rate[i] > 0.05 ? Math.ceil(nowL + (70 - a[a.length - 1][1]) / rate[i]) + start - 1 : null));
  const xMax = Math.max(nowL + 4, Math.min(60, Math.max(...lim.map((l) => (l ? l - start + 2 : 0)), total - start + 1)));
  const proj = pts.map((a, i) => {
    const last = a[a.length - 1];
    return [last, [xMax, last[1] + rate[i] * (xMax - last[0])]] as [number, number][];
  });
  const yMax = Math.max(80, Math.ceil(Math.max(...proj.map((p) => p[1][1]).filter((x) => x < 120)) / 20) * 20);
  const win = session?.pitWindow;
  const bands: Band[] = [];
  if (win) bands.push({ x: ((win.ideal - start + 1) / xMax) * 1000, y: 0, w: ((win.latest - win.ideal + 1) / xMax) * 1000, h: 300, c: '#f2f2f710' });
  const rows: SideCell[][] = [0, 1, 2, 3].map((i) => [
    { t: WHEEL_NAMES[i], label: true, swatch: WHEEL_COLORS[i] },
    { t: `${Math.round(car?.tyreWear[i] ?? 0)}%`, bold: true },
    { t: `+${rate[i].toFixed(1)}` },
    { t: lim[i] ? `V${lim[i]}` : '—', c: lim[i] && lim[i]! <= total ? C.amber : C.muted },
  ]);
  if (numbersOnly) {
    return (
      <Panel w={w} h={h} title={`DESGASTE DOS PNEUS · STINT ${stint?.n ?? 1}`} right={`${c.name} · ${car?.tyreAge ?? 0} voltas`} hideHeader={hideHeader}>
        <div style={{ flex: 1, display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 8, padding: 12 }}>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} style={{ background: C.inner, borderTop: `3px solid ${WHEEL_COLORS[i]}`, padding: '8px 12px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
              <span className="lbl">{WHEEL_NAMES[i]}</span>
              <span style={{ ...mono, fontSize: 28, fontWeight: 700, color: wearColor(car?.tyreWear[i] ?? 0) }}>{Math.round(car?.tyreWear[i] ?? 0)}%</span>
              <span style={{ ...mono, fontSize: 12, color: C.muted }}>+{rate[i].toFixed(1)}/v · 70% {lim[i] ? `V${lim[i]}` : '—'}</span>
            </div>
          ))}
        </div>
      </Panel>
    );
  }
  return (
    <ChartPanel w={w} h={h} hideHeader={hideHeader} title={`DESGASTE DOS PNEUS · STINT ${stint?.n ?? 1}`} meta={`${c.name} · ${car?.tyreAge ?? 0} voltas`}
      legend={[...WHEEL_NAMES.map((n, i) => ({ l: n, c: WHEEL_COLORS[i] }))]}
      yl={[0, 1, 2, 3, 4].map((k) => `${Math.round(yMax - (yMax * k) / 4)}%`)}
      xl={[0, 1, 2, 3, 4].map((k) => `V${Math.round(start + (xMax * k) / 4)}`)}
      x0={0} x1={xMax} y0={0} y1={yMax}
      series={[...pts.map((a, i) => ({ pts: a, color: WHEEL_COLORS[i] })), ...proj.map((a, i) => ({ pts: a, color: WHEEL_COLORS[i], width: 1.5, dash: '5 4' }))]}
      bands={bands} refs={[{ y: 70, l: 'Limite 70%', c: C.hot }]} fmt={(v) => `${v.toFixed(1)}%`} xfmt={(x) => `Volta ${Math.floor(start + x)}`}
      side={{ width: 210, cols: '34px 1fr 1fr 1fr', head: ['', 'AGORA', '/VOLTA', '70% EM'], rows }}
      empty={!car ? 'À espera dos dados de desgaste.' : undefined}
      note={`Tracejado: projeção.${win ? ` Zona clara: janela de box V${win.ideal}–V${win.latest}.` : ''}`}
      ariaLabel="Desgaste de cada pneu por volta, com projeção até ao limite de 70%" />
  );
}

// ---------- Temperatura dos pneus por volta ----------
export function WTyreTemp({ w, h, options, hideHeader }: WidgetProps) {
  const cur = useStore((s) => s.heavy?.current);
  const car = useStore((s) => s.snap?.car);
  const length = useStore((s) => s.snap?.session?.trackLength ?? 5000);
  const units = useUnits();
  const core = options?.variante === 'Núcleo' || options?.canal === 'nucleo';
  const keys = core ? (['iFL', 'iFR', 'iRL', 'iRR'] as const) : (['tFL', 'tFR', 'tRL', 'tRR'] as const);
  const series = keys.map((k, i) => ({ pts: channelSeries(cur?.[k]), maxStep: 1.5 / Math.max(1,(cur?.[k]?.length ?? 0)-1), color: WHEEL_COLORS[i], width: 1.8 }));
  const now = car ? (core ? car.tyreInner : car.tyreSurface) : [0, 0, 0, 0];
  const rows: SideCell[][] = [0, 1, 2, 3].map((i) => {
    const mx = Math.max(0, ...series[i].pts.map((p) => p[1]));
    return [{ t: WHEEL_NAMES[i], label: true, swatch: WHEEL_COLORS[i] }, { t: `${units.temp(now[i])}°`, c: tyreHeat(now[i]), bold: true }, { t: mx ? `${units.temp(mx)}°` : '—' }];
  });
  return (
    <ChartPanel w={w} h={h} hideHeader={hideHeader} title="TEMPERATURA DOS PNEUS · VOLTA ATUAL" meta={core ? 'Núcleo' : 'Superfície'}
      legend={[...WHEEL_NAMES.map((n, i) => ({ l: n, c: WHEEL_COLORS[i] })), { l: `janela ${units.temp(85)}–${units.temp(105)} ${units.tempUnit}`, c: '#00d85a55' }]}
      yl={[130, 112, 95, 78, 60].map((v) => `${units.temp(v)}°`)} xl={kmLabels(length)}
      x0={0} x1={1} y0={60} y1={130} series={series} bands={[yBand(85, 105, 60, 130, '#00d85a14')]}
      side={{ width: 210, cols: '34px 1fr 1fr', head: ['', 'AGORA', 'MÁX.'], rows }}
      empty={!cur ? 'À espera da volta atual.' : undefined}
      note="Os dianteiros aquecem nas travagens e os traseiros nas saídas lentas. Dados: Car Telemetry."
      fmt={(v) => `${units.temp(v)}°`} xfmt={(x) => `${((x * length) / 1000).toFixed(2)} km`} ariaLabel="Temperatura de cada pneu ao longo da volta, com a janela de funcionamento" />
  );
}

// ---------- Temperatura dos travões ----------
export function WBrakeTemp({ w, h, hideHeader }: WidgetProps) {
  const cur = useStore((s) => s.heavy?.current);
  const car = useStore((s) => s.snap?.car);
  const length = useStore((s) => s.snap?.session?.trackLength ?? 5000);
  const units = useUnits();
  const keys = ['bFL', 'bFR', 'bRL', 'bRR'] as const;
  const series = keys.map((k, i) => ({ pts: channelSeries(cur?.[k]), maxStep: 1.5 / Math.max(1,(cur?.[k]?.length ?? 0)-1), color: WHEEL_COLORS[i], width: 1.6 }));
  const rows: SideCell[][] = [0, 1, 2, 3].map((i) => {
    const now = car?.brakeTemp[i] ?? 0;
    const mx = Math.max(0, ...series[i].pts.map((p) => p[1]));
    return [{ t: WHEEL_NAMES[i], label: true, swatch: WHEEL_COLORS[i] }, { t: `${units.temp(now)}°`, c: now > 1000 ? C.hot : now < 300 ? C.blue : C.text, bold: true }, { t: mx ? `${units.temp(mx)}°` : '—' }];
  });
  return (
    <ChartPanel w={w} h={h} hideHeader={hideHeader} title="TEMPERATURA DOS TRAVÕES · VOLTA ATUAL" meta={`Janela ${units.temp(400)}–${units.temp(1000)} ${units.tempUnit}`}
      legend={WHEEL_NAMES.map((n, i) => ({ l: n, c: WHEEL_COLORS[i] }))}
      yl={[1200, 900, 600, 300, 0].map((v) => `${units.temp(v)}°`)} xl={kmLabels(length)}
      x0={0} x1={1} y0={0} y1={1200} series={series} bands={[yBand(400, 1000, 0, 1200, '#00d85a10')]}
      side={{ width: 180, cols: '34px 1fr 1fr', head: ['', 'AGORA', 'PICO'], rows }}
      empty={!cur ? 'À espera da volta atual.' : undefined}
      note="Os picos marcam as travagens fortes. Dados: Car Telemetry."
      fmt={(v) => `${units.temp(v)}°`} xfmt={(x) => `${((x * length) / 1000).toFixed(2)} km`} ariaLabel="Temperatura de cada disco de travão ao longo da volta" />
  );
}

// ---------- ERS ----------
export function WEnergy({ w, h, options, hideHeader }: WidgetProps) {
  const car = useStore((s) => s.snap?.car);
  const barOnly = options?.variante === 'Só barra';
  if (!car) return <Panel w={w} h={h} title="ERS" right="4.0 MJ" hideHeader={hideHeader}><Empty>Sem dados.</Empty></Panel>;
  const pct = Math.round(car.ersPct);
  const lit = Math.round(pct / 10);
  const modes = ['NENHUM', 'MÉDIO', 'RÁPIDA', 'ULTRAP.'];
  return (
    <Panel w={w} h={h} title="ERS" right="4.0 MJ" hideHeader={hideHeader}>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 8, padding: '10px 12px 12px', minHeight: 0 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <span style={{ ...mono, fontSize: 30, fontWeight: 700, lineHeight: 1 }}>{pct}%</span>
          <span style={{ ...mono, fontSize: 13, color: C.muted }}>{(car.ersStoreJ / 1e6).toFixed(2)} MJ</span>
        </div>
        <div style={{ display: 'flex', gap: 3 }} role="meter" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Bateria">
          {Array.from({ length: 10 }, (_, i) => <i key={i} style={{ flex: 1, height: 10, background: i < lit ? (pct < 25 ? C.amber : C.green) : C.line }} />)}
        </div>
        {!barOnly && <>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }} title={ERS_MODE[car.ersMode]}>
            {modes.map((l, i) => {
              const on = i === car.ersMode;
              return <span key={l} style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.06em', padding: '2px 6px', border: `1px solid ${on ? C.text : C.field}`, color: on ? C.bg : C.muted, background: on ? C.text : 'transparent' }}>{l}</span>;
            })}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: 13, color: C.muted }}>
            <span>Recolhido K <b style={{ ...mono, color: C.text }}>{(car.ersHarvestKJ / 1e6).toFixed(2)}</b> · H <b style={{ ...mono, color: C.text }}>{(car.ersHarvestHJ / 1e6).toFixed(2)}</b></span>
            <span>Usado na volta <b style={{ ...mono, color: car.ersDeployedLapJ > 3.9e6 ? C.amber : C.text }}>{(car.ersDeployedLapJ / 1e6).toFixed(2)}</b> / 4.00</span>
          </div>
        </>}
      </div>
    </Panel>
  );
}

// ---------- Combustível ----------
export function WFuel({ w, h, options, hideHeader }: WidgetProps) {
  const car = useStore((s) => s.snap?.car);
  const session = useStore((s) => s.snap?.session);
  const lap = useStore((s) => s.snap?.lap);
  const units = useUnits();
  const marginOnly = options?.variante === 'Só margem';
  if (!car) return <Panel w={w} h={h} title="COMBUSTÍVEL" hideHeader={hideHeader}><Empty>Sem dados.</Empty></Panel>;
  const m = car.fuelLapsMargin;
  const left = session?.totalLaps ? Math.max(0, session.totalLaps - (lap?.num ?? 0) + 1 - (lap?.lapFraction ?? 0)) : null;
  const lapsInTank = car.fuelPerLap ? car.fuelKg / car.fuelPerLap : null;
  return (
    <Panel w={w} h={h} title="COMBUSTÍVEL" right={w < 300 ? undefined : `Mistura ${(FUEL_MIX[car.fuelMix] ?? '').toLowerCase()}`} hideHeader={hideHeader}>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 8, padding: '10px 12px 12px', minHeight: 0 }}>
        {!marginOnly && <>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
            <span style={{ ...mono, fontSize: 30, fontWeight: 700, lineHeight: 1 }}>{units.fuelLapsOnly && lapsInTank !== null ? lapsInTank.toFixed(1) : car.fuelKg.toFixed(2)}</span>
            <span style={{ fontSize: 13, color: C.muted }}>{units.fuelLapsOnly && lapsInTank !== null ? 'voltas' : 'kg'}</span>
          </div>
          <div style={{ height: 10, background: C.line }}><div style={{ height: 10, width: `${Math.min(100, (car.fuelKg / (car.fuelCapacity || 110)) * 100)}%`, background: C.text }} /></div>
        </>}
        <span style={{ fontSize: marginOnly ? 26 : 15, fontWeight: 700, color: m >= 0 ? C.green : C.bad }}>{m >= 0 ? '+' : '−'}{Math.abs(m).toFixed(1)} voltas de margem</span>
        {!marginOnly && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: 13, color: C.muted }}>
            <span>Consumo <b style={{ ...mono, color: C.text }}>{car.fuelPerLap?.toFixed(2) ?? '—'}</b> kg/volta</span>
            <span>Alvo <b style={{ ...mono, color: C.text }}>{car.fuelTargetPerLap?.toFixed(2) ?? '—'}</b>{left !== null ? ` · faltam ${Math.ceil(left)} voltas` : ''}</span>
          </div>
        )}
      </div>
    </Panel>
  );
}

// ---------- ERS por volta ----------
export function WERSLap({ w, h, hideHeader }: WidgetProps) {
  const laps = useStore((s) => s.snap?.laps ?? EMPTY);
  const D = laps.filter((l) => l.ersUsedMJ !== null && l.ersUsedMJ !== undefined).slice(-10);
  const n = Math.max(D.length, 1);
  const step = 1000 / n;
  const bw = step * 0.3;
  const bands: Band[] = D.flatMap((d, i) => {
    const x = i * step + step * 0.185;
    const hd = (Math.min(4.5, d.ersUsedMJ ?? 0) / 4.5) * 300;
    const hh = (Math.min(4.5, d.ersHarvestMJ ?? 0) / 4.5) * 300;
    return [{ x, y: 300 - hd, w: bw, h: hd, c: '#d95926', round: true }, { x: x + bw * 1.13, y: 300 - hh, w: bw, h: hh, c: '#199e70', round: true }];
  });
  const used = avg(D.map((d) => d.ersUsedMJ ?? 0));
  const rec = avg(D.map((d) => d.ersHarvestMJ ?? 0));
  return (
    <ChartPanel w={w} h={h} hideHeader={hideHeader} title="ERS POR VOLTA" meta={D.length ? `V${D[0].n}–V${D[D.length - 1].n}` : ''}
      legend={[{ l: 'Usada', c: '#d95926' }, { l: 'Recuperada (K + H)', c: '#199e70' }]} refs={[{ y: 4, l: 'Limite 4 MJ' }]}
      yl={['4.5', '3.4', '2.3', '1.1', '0 MJ']} columns xl={D.map((d) => `V${d.n}`)}
      x0={0} x1={1} y0={0} y1={4.5} series={[]} bands={bands}
      empty={D.length === 0 ? 'Os dados aparecem no fim de cada volta.' : undefined}
      note={D.length ? `Média: usas ${used.toFixed(1)} MJ e recuperas ${rec.toFixed(1)} MJ por volta.` : 'Dados: Car Status.'}
      ariaLabel="Energia usada e recuperada em cada volta, com o limite de 4 MJ" />
  );
}

// ---------- Unidade motriz ----------
export function WPU({ w, h, hideHeader }: WidgetProps) {
  const car = useStore((s) => s.snap?.car);
  const units = useUnits();
  if (!car) return <Panel w={w} h={h} title="UNIDADE MOTRIZ · DESGASTE" hideHeader={hideHeader}><Empty>Sem dados.</Empty></Panel>;
  const R: [string, number][] = [['Motor de combustão', car.pu.ice], ['MGU-H', car.pu.mguh], ['MGU-K', car.pu.mguk], ['Bateria (ES)', car.pu.es], ['Eletrónica (CE)', car.pu.ce], ['Turbo (TC)', car.pu.tc], ['Caixa de velocidades', car.damage.gearbox]];
  const state = car.pu.blown ? 'MOTOR PARTIDO' : car.pu.seized ? 'MOTOR GRIPADO' : 'Motor OK';
  return (
    <Panel w={w} h={h} title="UNIDADE MOTRIZ · DESGASTE" right={<span style={{ color: car.pu.blown || car.pu.seized ? C.bad : C.muted }}>{state}</span>} hideHeader={hideHeader}>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-around', padding: '6px 14px', minHeight: 0 }}>
        {R.map(([l, v]) => (
          <div key={l} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ width: Math.min(150, w * 0.35), fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden' }}>{l}</span>
            <div style={{ flex: 1, height: 8, background: C.line }}><div style={{ height: 8, width: `${Math.min(100, v)}%`, background: v > 60 ? C.hot : v > 30 ? C.amber : C.green }} /></div>
            <span style={{ width: 44, textAlign: 'right', ...mono, fontSize: 14 }}>{Math.round(v)}%</span>
          </div>
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', borderTop: `1px solid ${C.line}`, flex: 'none' }}>
        <div style={{ padding: '8px 14px', display: 'flex', flexDirection: 'column', borderRight: `1px solid ${C.line}` }}><span className="lbl">TEMPERATURA DO MOTOR</span><span style={{ ...mono, fontSize: 18, fontWeight: 500 }}>{units.temp(car.engineTemp)} {units.tempUnit}</span></div>
        <div style={{ padding: '8px 14px', display: 'flex', flexDirection: 'column' }}><span className="lbl">DANO NO MOTOR</span><span style={{ ...mono, fontSize: 18, fontWeight: 500 }}>{Math.round(car.damage.engine)}%</span></div>
      </div>
    </Panel>
  );
}

// ---------- Danos ----------
export function WDamage({ w, h, options, hideHeader }: WidgetProps) {
  const car = useStore((s) => s.snap?.car);
  const img = useStore((s) => s.settings?.appearance.carImage ?? '');
  const listOnly = options?.variante === 'Só lista';
  if (!car) return <Panel w={w} h={h} title="DANOS" hideHeader={hideHeader}><Empty>Sem dados.</Empty></Panel>;
  const D = car.damage;
  const R: [string, number][] = [['Asa diant. esq.', D.fwl], ['Asa diant. dir.', D.fwr], ['Asa traseira', D.rw], ['Fundo', D.floor], ['Difusor', D.diffuser], ['Pontões', D.sidepod], ['Caixa', D.gearbox], ['Motor', D.engine]];
  const faults = `DRS ${D.drsFault ? 'FALHA' : 'OK'} · ERS ${D.ersFault ? 'FALHA' : 'OK'}`;
  const carH = Math.max(140, h - 30 - 20);
  const carW = Math.round((carH * 208) / 562);
  return (
    <Panel w={w} h={h} title="DANOS" right={<span style={{ color: D.drsFault || D.ersFault ? C.bad : C.green }}>{faults}</span>} hideHeader={hideHeader}>
      <div style={{ flex: 1, display: 'flex', gap: 14, padding: '10px 14px', minHeight: 0 }}>
        {!listOnly && w >= 300 && (
          <div style={{ flex: 'none', display: 'flex', alignItems: 'center' }}>
            <CarTop w={carW} h={carH - 20} img={img} fwl={damageTint(D.fwl)} fwr={damageTint(D.fwr)} rw={damageTint(D.rw)} floor={damageTint(D.floor)} diff={damageTint(D.diffuser)} spl={damageTint(D.sidepod)} spr={damageTint(D.sidepod)} tfl="#1c1c26" tfr="#1c1c26" trl="#1c1c26" trr="#1c1c26" />
          </div>
        )}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', minWidth: 0 }}>
          {R.map(([l, v]) => (
            <div key={l} style={{ display: 'flex', alignItems: 'center', gap: 8, height: 32, borderBottom: `1px solid ${C.line2}` }}>
              <i style={{ width: 10, height: 10, background: damageColor(v), display: 'inline-block', flex: 'none' }} />
              <span style={{ flex: 1, fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden' }}>{l}</span>
              <span style={{ ...mono, fontSize: 14 }}>{Math.round(v)}%</span>
            </div>
          ))}
          <div style={{ display: 'flex', gap: 12, marginTop: 10, fontSize: 12, color: C.muted }}>
            <span><b style={{ color: C.green }}>■</b> 0–10%</span><span><b style={{ color: C.amber }}>■</b> 10–30%</span><span><b style={{ color: C.hot }}>■</b> &gt;30%</span>
          </div>
        </div>
      </div>
    </Panel>
  );
}

// ---------- Jogos de pneus ----------
export function WTyreSets({ w, h, hideHeader }: WidgetProps) {
  const sets = useStore((s) => s.snap?.tyreSets ?? EMPTY);
  const list = sets.filter((s) => s.available || s.fitted);
  const best = list.filter((s) => !s.fitted).sort((a, b) => a.wear - b.wear)[0];
  return (
    <Panel w={w} h={h} title="JOGOS DE PNEUS" right={`${list.length} disponíveis`} hideHeader={hideHeader}>
      {list.length === 0 ? <Empty>À espera do pacote Tyre Sets.</Empty> : (
        <div className="scroll" style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '4px 12px', minHeight: 0 }}>
          {list.map((s) => {
            const c = compound(s.visual);
            const st = s.fitted ? 'MONTADO' : s.wear === 0 ? 'NOVO' : 'USADO';
            return (
              <div key={s.idx} style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 36, flex: 'none', borderBottom: `1px solid ${C.line2}` }}>
                <Tyre visual={s.visual} size={26} />
                <span style={{ flex: 1, fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden' }}>{c.name} {ACTUAL_COMPOUNDS[s.actual] ?? ''}{best?.idx === s.idx ? <span style={{ color: C.green, fontSize: 11, marginLeft: 6 }}>SUGERIDO</span> : null}</span>
                <span style={{ width: 64, fontSize: 12, fontWeight: 700, color: st === 'MONTADO' ? C.text : st === 'NOVO' ? C.green : C.muted }}>{st}</span>
                <div style={{ width: 70, height: 6, background: C.line }}><div style={{ height: 6, width: `${s.wear}%`, background: C.text }} /></div>
                <span style={{ width: 40, textAlign: 'right', ...mono, fontSize: 13 }}>{s.wear}%</span>
              </div>
            );
          })}
        </div>
      )}
      <div style={{ flex: 'none', padding: '6px 12px 8px', fontSize: 12, color: C.muted }}>Dados: Tyre Sets. A app sugere o jogo mais fresco para cada paragem.</div>
    </Panel>
  );
}

// ---------- Forças G ----------
export function WGForce({ w, h, options, hideHeader }: WidgetProps) {
  const live = useStore((s) => s.live);
  const peak = useStore((s) => s.peakG);
  const numbersOnly = options?.variante === 'Só números';
  const now = live[live.length - 1];
  const cutoff = (now?.t ?? 0) - 2000;
  const trail = live.filter((p) => p.t >= cutoff).map((p) => `${(120 + p.lat * 22).toFixed(1)},${(120 - p.lon * 22).toFixed(1)}`).join(' ');
  const vals = [
    { l: 'LATERAL', v: now ? `${Math.abs(now.lat).toFixed(1)} G` : '—' },
    { l: 'LONGIT.', v: now ? `${now.lon.toFixed(1)} G` : '—' },
    { l: 'PICO', v: `${peak.toFixed(1)} G` },
  ];
  return (
    <Panel w={w} h={h} title="FORÇAS G" right="últimos 2 s" hideHeader={hideHeader}>
      <div style={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 10 }}>
        {numbersOnly ? (
          <span style={{ ...mono, fontSize: Math.min(64, w / 5), fontWeight: 700 }}>{now ? Math.hypot(now.lat, now.lon).toFixed(1) : '0.0'} G</span>
        ) : (
          <svg viewBox="0 0 240 240" style={{ width: '100%', height: '100%' }} role="img" aria-label="Círculo de aderência com forças laterais e longitudinais">
            <g fill="none" stroke={C.line} strokeWidth="1">
              {[22, 44, 66, 88, 110].map((r) => <circle key={r} cx="120" cy="120" r={r} />)}
              <line x1="10" y1="120" x2="230" y2="120" /><line x1="120" y1="10" x2="120" y2="230" />
            </g>
            <text x="124" y="34" fill={C.muted} fontSize="10" fontFamily="Roboto Mono">4G</text>
            <text x="124" y="78" fill={C.muted} fontSize="10" fontFamily="Roboto Mono">2G</text>
            <polyline points={trail} fill="none" stroke={C.red} strokeOpacity=".7" strokeWidth="2" />
            {now && <circle cx={120 + Math.max(-5, Math.min(5, now.lat)) * 22} cy={120 - Math.max(-5, Math.min(5, now.lon)) * 22} r="6" fill={C.text} />}
          </svg>
        )}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', borderTop: `1px solid ${C.line}`, flex: 'none' }}>
        {vals.map((v) => <div key={v.l} style={{ padding: '8px 12px', display: 'flex', flexDirection: 'column' }}><span className="lbl">{v.l}</span><span style={{ ...mono, fontSize: 18, fontWeight: 500 }}>{v.v}</span></div>)}
      </div>
    </Panel>
  );
}

// ---------- Inputs ao vivo ----------
export function WTrace({ w, h, options, hideHeader }: WidgetProps) {
  const live = useStore((s) => s.live);
  const pedalsOnly = options?.variante === 'Só pedais';
  const now = live[live.length - 1];
  const t1 = now?.t ?? 0;
  const x = (t: number) => (400 - ((t1 - t) / 8000) * 400).toFixed(1);
  const mk = (f: (p: typeof live[number]) => number) => live.map((p,i) => (!i || p.t-live[i-1].t>500 ? "M":"L") + `${x(p.t)},${f(p).toFixed(1)}`).join(' ');
  let bands = [
    { l: 'ACELERADOR', s: 'ACEL', pts: mk((p) => 96 - p.thr * 0.92), c: C.green, v: now ? `${Math.round(now.thr)}%` : '—' },
    { l: 'TRAVÃO', s: 'TRAV', pts: mk((p) => 96 - p.brk * 0.92), c: C.hot, v: now ? `${Math.round(now.brk)}%` : '—' },
    { l: 'VOLANTE', s: 'VOL', pts: mk((p) => 50 - p.steer * 44), c: C.text, v: now ? `${Math.round(now.steer * 90)}°` : '—' },
  ];
  if (pedalsOnly) bands = bands.slice(0, 2);
  return (
    <Panel w={w} h={h} title="INPUTS AO VIVO" right="últimos 8 s" hideHeader={hideHeader}>
      <div style={{ flex: 1, display: 'flex', gap: 12, padding: '10px 12px 12px', minHeight: 0 }}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
          {bands.map((b) => (
            <div key={b.l} style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2, minHeight: 0 }}>
              <span className="lbl">{b.l}</span>
              <svg viewBox="0 0 400 100" preserveAspectRatio="none" style={{ flex: 1, minHeight: 0, width: '100%', background: C.inner }} aria-hidden="true">
                <line x1="0" y1="50" x2="400" y2="50" stroke={C.line} strokeWidth="1" vectorEffect="non-scaling-stroke" />
                <path d={b.pts} fill="none" stroke={b.c} strokeWidth="2" vectorEffect="non-scaling-stroke" />
              </svg>
            </div>
          ))}
        </div>
        <div style={{ width: 86, display: 'flex', flexDirection: 'column', justifyContent: 'space-around' }}>
          {bands.map((b) => (
            <div key={b.l} style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
              <span className="lbl">{b.s}</span><span style={{ ...mono, fontSize: 22, fontWeight: 500, color: b.c }}>{b.v}</span>
            </div>
          ))}
        </div>
      </div>
    </Panel>
  );
}

// ---------- Escorregamento ----------
export function WSlip({ w, h, options, hideHeader }: WidgetProps) {
  const live = useStore((s) => s.live);
  const all4 = options?.variante === 'Quatro rodas';
  const now = live[live.length - 1];
  const t1 = now?.t ?? 0;
  const wheels = all4 ? [0, 1, 2, 3] : [2, 3];
  const series = wheels.map((i) => ({ maxStep: 0.5, pts: live.map((p) => [8 - (t1 - p.t) / 1000, Math.min(20, Math.abs(p.slipRatio[i]) * 100)] as [number, number]), color: WHEEL_COLORS[i], width: 1.8 }));
  const rows: SideCell[][] = [0, 1, 2, 3].map((i) => {
    const s = now ? Math.abs(now.slipRatio[i]) * 100 : 0;
    return [{ t: WHEEL_NAMES[i], label: true, swatch: WHEEL_COLORS[i] }, { t: `${s.toFixed(1)}%`, c: s > 10 ? C.hot : C.text, bold: true }, { t: now ? `${((now.slipAngle[i] * 180) / Math.PI).toFixed(1)}°` : '—' }];
  });
  return (
    <ChartPanel w={w} h={h} hideHeader={hideHeader} title="ESCORREGAMENTO DAS RODAS" meta="últimos 8 s"
      legend={[...wheels.map((i) => ({ l: WHEEL_NAMES[i], c: WHEEL_COLORS[i] }))]}
      yl={['20%', '15%', '10%', '5%', '0%']} xl={['−8 s', '−6', '−4', '−2', 'agora']}
      x0={0} x1={8} y0={0} y1={20} series={series} refs={[{ y: 10, l: 'Patinagem 10%', c: C.hot }]} fmt={(v) => `${v.toFixed(1)}%`} xfmt={(x) => `há ${(8 - x).toFixed(1)} s`}
      side={{ width: 160, cols: '30px 1fr 1fr', head: ['', 'RÁCIO', 'ÂNGULO'], rows }}
      empty={live.length < 2 ? 'À espera do pacote Motion Ex.' : undefined}
      note="Picos à saída das curvas lentas = patinagem ao acelerar. Dados: Motion Ex."
      ariaLabel="Escorregamento das rodas nos últimos 8 segundos" />
  );
}

// ---------- Altura ao solo ----------
export function WAero({ w, h, hideHeader }: WidgetProps) {
  const cur = useStore((s) => s.heavy?.current);
  const car = useStore((s) => s.snap?.car);
  const length = useStore((s) => s.snap?.session?.trackLength ?? 5000);
  const a = channelSeries(cur?.hF);
  const b = channelSeries(cur?.hR);
  const f = car ? car.aero.frontHeight * 1000 : 0;
  const r = car ? car.aero.rearHeight * 1000 : 0;
  const mf = a.length ? Math.min(...a.map((p) => p[1])) : null;
  const mr = b.length ? Math.min(...b.map((p) => p[1])) : null;
  const rows: SideCell[][] = [
    [{ t: 'Frente', label: true }, { t: `${f.toFixed(1)} mm`, bold: true }],
    [{ t: 'Traseira', label: true }, { t: `${r.toFixed(1)} mm`, bold: true }],
    [{ t: 'Rake', label: true }, { t: `${(r - f).toFixed(1)} mm` }],
    [{ t: 'Mín. frente', label: true }, { t: mf === null ? '—' : `${mf.toFixed(1)} mm`, c: mf !== null && mf < 30 ? C.amber : C.text }],
    [{ t: 'Mín. traseira', label: true }, { t: mr === null ? '—' : `${mr.toFixed(1)} mm` }],
  ];
  return (
    <ChartPanel w={w} h={h} hideHeader={hideHeader} title="ALTURA AO SOLO · VOLTA ATUAL" meta="O fundo toca abaixo de 25 mm"
      legend={[{ l: 'Frente', c: C.blue }, { l: 'Traseira', c: '#d95926' }]}
      yl={['100', '75', '50', '25', '0 mm']} xl={kmLabels(length)}
      x0={0} x1={1} y0={0} y1={100} series={[{ pts: a, color: C.blue, maxStep: 1.5 / Math.max(1,(cur?.hF.length ?? 0)-1) }, { pts: b, color: '#d95926', maxStep: 1.5 / Math.max(1,(cur?.hR.length ?? 0)-1) }]} refs={[{ y: 25, l: 'Limite 25 mm', c: C.hot }]} fmt={(v) => `${v.toFixed(1)} mm`} xfmt={(x) => `${((x * length) / 1000).toFixed(2)} km`}
      side={{ width: 190, cols: '1fr 1fr', head: ['', ''], rows }}
      empty={!cur ? 'À espera do pacote Motion Ex.' : undefined}
      note="Nas retas a carga aerodinâmica baixa o carro. Ajuda a afinar alturas e suspensão. Dados: Motion Ex."
      ariaLabel="Altura aerodinâmica da frente e da traseira ao longo da volta" />
  );
}
