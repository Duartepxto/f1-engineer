// Engenheiro de corrida por regras: reage a eventos e a limiares da telemetria
// com frases curtas de rádio. Os números citados vêm sempre do estado.
import type { GameEvent } from '../udp/packets';
import type { TelemetryState, LapClosed } from '../state/telemetry';
import type { Settings, RadioMessage } from '../../shared/types';
import { formatLap, compound, driverCode, sessionKind } from '../../shared/f1';

type Lang = Settings['radio']['language'];
type Say = Omit<RadioMessage, 'id' | 'at' | 'lap' | 'sessionTime'>;

const s1 = (ms: number) => (Math.abs(ms) / 1000).toFixed(1);

export class RuleEngineer {
  private lastSaid = new Map<string, number>();
  private flag = 'green';
  private lastRainWarn = 0;
  private lastDamage = 0;
  private hotTyresSince: number | null = null;
  private lastPenalties = 0;
  private windowAnnounced = false;

  constructor(private getSettings: () => Settings) {}

  private get lang(): Lang { return this.getSettings().radio.language; }
  private t(pt: string, en: string): string { return this.lang === 'en' ? en : pt; }

  private say(s: TelemetryState, key: string, cooldownMs: number, m: Say): void {
    const now = Date.now();
    const last = this.lastSaid.get(key) ?? 0;
    if (now - last < cooldownMs) return;
    this.lastSaid.set(key, now);
    const verbosity = this.getSettings().ai.verbosity;
    if (verbosity === 'min' && m.priority < 2) return;
    s.pushRadio({ speak: true, ...m });
  }

  resetSession(): void {
    this.lastSaid.clear();
    this.flag = 'green';
    this.hotTyresSince = null;
    this.lastPenalties = 0;
    this.windowAnnounced = false;
  }

  onEvent(ev: GameEvent, s: TelemetryState): void {
    const name = (i: number) => driverCode(s.participants[i]?.name ?? '');
    switch (ev.code) {
      case 'SSTA':
        this.say(s, 'start', 5000, { kind: 'info', priority: 1, text: this.t('Rádio a funcionar. Estou contigo.', 'Radio check. I am with you.') });
        break;
      case 'FTLP':
        if ('vehicleIdx' in ev && ev.vehicleIdx === s.playerIdx) this.say(s, 'ftlp', 10000, { kind: 'info', priority: 2, text: this.t(`Volta mais rápida da sessão, ${formatLap((ev as any).lapTime * 1000)}. Excelente.`, `Fastest lap of the session, ${formatLap((ev as any).lapTime * 1000)}. Great job.`) });
        break;
      case 'DRSE':
        this.say(s, 'drse', 60000, { kind: 'info', priority: 1, text: this.t('DRS ativado.', 'DRS enabled.') });
        break;
      case 'DRSD':
        this.say(s, 'drsd', 60000, { kind: 'warn', priority: 2, text: this.t('DRS desativado.', 'DRS disabled.') });
        break;
      case 'PENA':
        if ('vehicleIdx' in ev && ev.vehicleIdx === s.playerIdx) {
          const e = ev as Extract<GameEvent, { code: 'PENA' }>;
          const txt = e.penaltyType === 2 || e.penaltyType === 4
            ? this.t(`Penalização de ${e.time} segundos.`, `${e.time} second penalty.`)
            : e.penaltyType === 0 ? this.t('Drive-through. Tens de cumprir.', 'Drive-through penalty. Box to serve.')
            : e.penaltyType === 5 ? this.t('Aviso dos comissários. Cuidado com os limites.', 'Warning from the stewards. Watch track limits.')
            : this.t('Decisão dos comissários contra nós.', 'Stewards decision against us.');
          this.say(s, 'pena' + e.penaltyType, 3000, { kind: 'warn', priority: 2, text: txt });
        }
        break;
      case 'RTMT':
        if ('vehicleIdx' in ev && ev.vehicleIdx !== s.playerIdx) this.say(s, 'rtmt' + ev.vehicleIdx, 30000, { kind: 'info', priority: 1, text: this.t(`${name(ev.vehicleIdx)} abandonou.`, `${name(ev.vehicleIdx)} has retired.`) });
        break;
      case 'COLL':
        if ('vehicle1Idx' in ev && (ev.vehicle1Idx === s.playerIdx || ev.vehicle2Idx === s.playerIdx)) this.say(s, 'coll', 8000, { kind: 'warn', priority: 2, text: this.t('Contacto. Vê os danos no ecrã.', 'Contact. Check the damage.') });
        break;
      case 'OVTK':
        if ('overtakingVehicleIdx' in ev) {
          if (ev.overtakingVehicleIdx === s.playerIdx) this.say(s, 'ovtk', 5000, { kind: 'info', priority: 1, text: this.t(`Boa ultrapassagem ao ${name(ev.beingOvertakenVehicleIdx)}.`, `Good move on ${name(ev.beingOvertakenVehicleIdx)}.`) });
          else if (ev.beingOvertakenVehicleIdx === s.playerIdx) this.say(s, 'ovtkd', 5000, { kind: 'warn', priority: 1, text: this.t(`${name(ev.overtakingVehicleIdx)} passou-te. Recupera no próximo setor.`, `${name(ev.overtakingVehicleIdx)} is through. Fight back next sector.`) });
        }
        break;
      case 'CHQF':
        this.say(s, 'chqf', 30000, { kind: 'info', priority: 2, text: this.t('Bandeira de xadrez. Bom trabalho, volta de arrefecimento.', 'Chequered flag. Good job, cool-down lap.') });
        break;
    }
  }

  onLapClosed(info: LapClosed, s: TelemetryState): void {
    const kind = sessionKind(s.session?.sessionType ?? 0);
    if (!info.valid) {
      this.say(s, 'invalid', 5000, { kind: 'warn', priority: 1, text: this.t('Volta anulada. Limites de pista.', 'Lap deleted. Track limits.') });
      return;
    }
    if (info.personalBest && !info.sessionBest) {
      this.say(s, 'pb', 5000, { kind: 'info', priority: 1, text: this.t(`Melhor volta pessoal, ${formatLap(info.timeMs)}.`, `Personal best, ${formatLap(info.timeMs)}.`) });
    } else if (info.sessionBest && kind !== 'corrida') {
      this.say(s, 'sb', 5000, { kind: 'info', priority: 2, text: this.t(`Estás em primeiro com ${formatLap(info.timeMs)}.`, `You are P1 with ${formatLap(info.timeMs)}.`) });
    }
    if (kind === 'corrida') {
      const g = s.gapsAround();
      const lap = s.player?.currentLapNum ?? 0;
      if (g.ahead !== null && g.codeAhead && this.getSettings().ai.verbosity !== 'min') {
        const hist = s.gapHistory.slice(-4);
        const trend = hist.length >= 3 && hist[0].ahead !== null && hist[hist.length - 1].ahead !== null
          ? (hist[hist.length - 1].ahead! - hist[0].ahead!) / (hist.length - 1) : null;
        const trendTxt = trend === null ? '' : trend < -50
          ? this.t(` A ganhar ${s1(trend)} por volta.`, ` Gaining ${s1(trend)} a lap.`)
          : trend > 50 ? this.t(` A perder ${s1(trend)} por volta.`, ` Losing ${s1(trend)} a lap.`) : '';
        if (lap % 3 === 0) this.say(s, 'gap', 20000, { kind: 'info', priority: 1, text: this.t(`${s1(g.ahead)} atrás do ${g.codeAhead}.`, `${s1(g.ahead)} behind ${g.codeAhead}.`) + trendTxt });
      }
      const strat = s.strategy();
      if (strat?.windowOpen && !this.windowAnnounced) {
        this.windowAnnounced = true;
        this.say(s, 'window', 60000, { kind: 'alert', priority: 2, text: this.t(`Janela de box aberta. Regressas em P${strat.rejoinPos ?? '?'}.`, `Pit window is open. You would rejoin P${strat.rejoinPos ?? '?'}.`), suggestion: this.t('Box nesta volta?', 'Box this lap?') });
      }
      const car = s.carLive();
      if (car?.fuelLapsMargin !== undefined && car.fuelLapsMargin < -0.3) {
        this.say(s, 'fuel', 90000, { kind: 'warn', priority: 2, text: this.t(`Combustível curto, ${car.fuelLapsMargin.toFixed(1)} voltas. Faz lift and coast.`, `Fuel is short, ${car.fuelLapsMargin.toFixed(1)} laps. Lift and coast.`), suggestion: this.t('Mistura pobre até recuperarmos.', 'Lean mix until we recover.') });
      }
      const limit = strat?.tyreLimitLap;
      if (limit && s.session && limit <= s.session.totalLaps && limit - lap <= 3 && limit - lap >= 0) {
        this.say(s, 'tyrelimit', 120000, { kind: 'warn', priority: 2, text: this.t(`Os pneus chegam aos 70% na volta ${limit}.`, `Tyres reach 70% wear on lap ${limit}.`) });
      }
    }
  }

  /** Verificações periódicas (cerca de 2 vezes por segundo). */
  tick(s: TelemetryState): void {
    const info = s.sessionInfo();
    if (!info) return;
    const react = this.getSettings().flags.react;
    if (info.flag !== this.flag) {
      const f = info.flag;
      this.flag = f;
      if (f === 'sc' && react.sc) this.say(s, 'sc', 20000, { kind: 'alert', priority: 3, text: this.t('Safety Car na pista. Mantém o delta positivo.', 'Safety car deployed. Keep the delta positive.'), suggestion: s.strategy()?.effectiveLossS ? this.t(`Parar agora custa ${s.strategy()!.effectiveLossS.toFixed(1)} s.`, `A stop now costs ${s.strategy()!.effectiveLossS.toFixed(1)} s.`) : undefined });
      else if (f === 'vsc' && react.vsc) this.say(s, 'vsc', 20000, { kind: 'alert', priority: 3, text: this.t('Virtual Safety Car. Respeita o delta.', 'Virtual safety car. Respect the delta.') });
      else if (f === 'red' && react.red) this.say(s, 'red', 20000, { kind: 'alert', priority: 3, text: this.t('Bandeira vermelha. Entra devagar nas boxes.', 'Red flag. Slowly back to the pits.') });
      else if (f === 'yellow' && react.yellow) this.say(s, 'yellow', 15000, { kind: 'alert', priority: 2, text: info.flagSector ? this.t(`Amarela no setor ${info.flagSector}. Não ultrapasses.`, `Yellow flag sector ${info.flagSector}. No overtaking.`) : this.t('Amarela. Não ultrapasses.', 'Yellow flag. No overtaking.') });
      else if (f === 'blue' && react.blue) this.say(s, 'blue', 20000, { kind: 'warn', priority: 1, text: this.t('Azul. Deixa passar.', 'Blue flag. Let him by.') });
      else if (f === 'green') this.say(s, 'green', 10000, { kind: 'info', priority: 2, text: this.t('Verde, verde. Pista livre.', 'Green, green. Track is clear.') });
    }

    // chuva a chegar
    if (react.rain && Date.now() - this.lastRainWarn > 180000) {
      const soon = info.forecast.find((f) => f.offsetMin > 0 && f.offsetMin <= 15 && f.rain >= 40);
      if (soon && info.weather <= 2) {
        this.lastRainWarn = Date.now();
        this.say(s, 'rain', 180000, { kind: 'warn', priority: 2, text: this.t(`Chuva prevista em ${soon.offsetMin} minutos, ${soon.rain}%.`, `Rain expected in ${soon.offsetMin} minutes, ${soon.rain}%.`) });
      }
    }

    const car = s.carLive();
    if (!car) return;
    // danos novos
    const d = car.damage;
    const worst = Math.max(d.fwl, d.fwr, d.rw, d.floor, d.diffuser, d.sidepod);
    if (worst >= 15 && worst > this.lastDamage + 8) {
      const part = worst === d.fwl ? this.t('asa dianteira esquerda', 'front left wing') : worst === d.fwr ? this.t('asa dianteira direita', 'front right wing') : worst === d.rw ? this.t('asa traseira', 'rear wing') : worst === d.floor ? this.t('fundo', 'floor') : worst === d.diffuser ? this.t('difusor', 'diffuser') : this.t('pontões', 'sidepods');
      this.say(s, 'damage', 10000, { kind: 'warn', priority: 2, text: this.t(`Dano na ${part}, ${worst}%.`, `Damage to the ${part}, ${worst}%.`), suggestion: worst >= 30 ? this.t('Considera trocar a asa na próxima paragem.', 'Consider a wing change at the next stop.') : undefined });
    }
    this.lastDamage = Math.max(this.lastDamage, worst);
    // pneus demasiado quentes durante 20 s
    const hot = car.tyreSurface.some((t) => t > 112);
    if (hot && car.speed > 80) {
      this.hotTyresSince ??= Date.now();
      if (Date.now() - this.hotTyresSince > 20000) {
        const hottest = Math.max(...car.tyreSurface);
        this.say(s, 'hot', 60000, { kind: 'warn', priority: 1, text: this.t(`Pneus quentes, ${Math.round(hottest)} graus. Gere as saídas.`, `Tyres are hot, ${Math.round(hottest)} degrees. Manage the exits.`) });
      }
    } else this.hotTyresSince = null;
    const lap = s.lapState();
    if (lap && lap.penaltiesSec > this.lastPenalties) this.lastPenalties = lap.penaltiesSec;
  }

  /** Resposta local a uma pergunta escrita, só com dados da telemetria. */
  answer(q: string, s: TelemetryState): string {
    const text = q.toLowerCase();
    const car = s.carLive();
    const lap = s.lapState();
    const strat = s.strategy();
    const has = (...k: string[]) => k.some((w) => text.includes(w));
    if (!car || !lap) return this.t('Ainda não tenho dados do carro.', 'No car data yet.');
    if (has('pneu', 'tyre', 'tire')) {
      const c = compound(car.compoundVisual);
      const wear = car.tyreWear.map((w) => Math.round(w));
      const temp = car.tyreSurface.map((t) => Math.round(t));
      return this.t(`${c.name}, ${car.tyreAge} voltas. Desgaste ${wear.join('/')}%. Superfície ${temp.join('/')} graus.`, `${c.name}, ${car.tyreAge} laps. Wear ${wear.join('/')}%. Surface ${temp.join('/')} degrees.`);
    }
    if (has('gap', 'diferença', 'frente', 'ahead', 'atrás', 'behind')) {
      const a = lap.gapAheadMs !== null && lap.codeAhead ? this.t(`${s1(lap.gapAheadMs)} para o ${lap.codeAhead}`, `${s1(lap.gapAheadMs)} to ${lap.codeAhead}`) : this.t('ninguém à frente', 'nobody ahead');
      const b = lap.gapBehindMs !== null && lap.codeBehind ? this.t(`${s1(lap.gapBehindMs)} de vantagem sobre o ${lap.codeBehind}`, `${s1(lap.gapBehindMs)} over ${lap.codeBehind}`) : '';
      return this.t(`P${lap.position}. ${a}${b ? ', ' + b : ''}.`, `P${lap.position}. ${a}${b ? ', ' + b : ''}.`);
    }
    if (has('box', 'parar', 'pit', 'paragem')) {
      if (!strat) return this.t('Sem dados de estratégia.', 'No strategy data.');
      const pos = strat.rejoinPos ? this.t(`, regressas em P${strat.rejoinPos}`, `, rejoin P${strat.rejoinPos}`) : '';
      return this.t(`Parar agora custa ${strat.effectiveLossS.toFixed(1)} s${pos}.`, `A stop now costs ${strat.effectiveLossS.toFixed(1)} s${pos}.`) + (strat.windowOpen ? this.t(' A janela está aberta.', ' The window is open.') : '');
    }
    if (has('combust', 'fuel')) {
      return this.t(`${car.fuelKg.toFixed(1)} kg, margem de ${car.fuelLapsMargin.toFixed(1)} voltas.`, `${car.fuelKg.toFixed(1)} kg, ${car.fuelLapsMargin.toFixed(1)} laps margin.`);
    }
    if (has('dano', 'damage', 'asa', 'wing')) {
      const d = car.damage;
      return this.t(`Asa dianteira ${d.fwl}/${d.fwr}%, traseira ${d.rw}%, fundo ${d.floor}%, difusor ${d.diffuser}%.`, `Front wing ${d.fwl}/${d.fwr}%, rear wing ${d.rw}%, floor ${d.floor}%, diffuser ${d.diffuser}%.`);
    }
    if (has('ritmo', 'pace', 'volta', 'lap')) {
      const laps = s.lapRecords().filter((l) => l.valid).slice(-5);
      if (!laps.length) return this.t('Ainda sem voltas completas.', 'No complete laps yet.');
      const avgMs = laps.reduce((a, l) => a + l.timeMs, 0) / laps.length;
      return this.t(`Média das últimas ${laps.length} voltas: ${formatLap(avgMs)}. Melhor ${formatLap(lap.bestMs)}.`, `Average of last ${laps.length} laps: ${formatLap(avgMs)}. Best ${formatLap(lap.bestMs)}.`);
    }
    if (has('ers', 'bateria', 'battery')) return this.t(`Bateria a ${Math.round(car.ersPct)}%.`, `Battery at ${Math.round(car.ersPct)}%.`);
    if (has('tempo', 'weather', 'chuva', 'rain')) {
      const info = s.sessionInfo();
      const next = info?.forecast.find((f) => f.offsetMin > 0);
      return this.t(`Pista a ${info?.trackTemp} graus. ${next ? `Daqui a ${next.offsetMin} min, chuva ${next.rain}%.` : ''}`, `Track at ${info?.trackTemp} degrees. ${next ? `In ${next.offsetMin} min, rain ${next.rain}%.` : ''}`);
    }
    return this.t('Pergunta-me por pneus, gaps, box, combustível, danos, ritmo, ERS ou tempo.', 'Ask me about tyres, gaps, box, fuel, damage, pace, ERS or weather.');
  }
}
