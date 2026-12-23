// Estado da sessão: junta os pacotes UDP e calcula tudo o que a interface mostra.
// Os números vêm sempre do jogo ou de cálculos deste ficheiro; nada é inventado.
import {
  PacketId, type Packet, type SessionData, type LapDataEntry, type ParticipantData, type CarTelemetryData,
  type CarStatusData, type CarDamageData, type CarMotionData, type MotionExData, type CarSetupData,
  type SessionHistoryData, type TyreSetData, type GameEvent, type Quad,
} from '../udp/packets';
import { TRACKS, SESSION_NAMES, sessionKind, team, driverIdentity } from '../../shared/f1';
import type {
  Snapshot, SessionInfo, CarRow, CarLive, LapState, LapRecord, StintInfo, TyreSetInfo, CarSetupInfo,
  StrategyInfo, RadioMessage, HeavyData, Trace, TrackMap, TrackCorner, CornerInfo, Wheels, FlagState, LinkStatus, Settings,
} from '../../shared/types';
import { TRACE_STEP } from '../../shared/types';
import { emptyTrace, binOf, record, truncate, valueAt, coverage, downsample, type Sample } from './trace';

import { Splits } from './splits';
import { alignTrack, storedTrack, type Points } from '../tracks';
const ui = (a: Quad | number[]): Wheels => [a[2], a[3], a[0], a[1]]; // EA [TE,TD,DE,DD] -> [DE,DD,TE,TD]
const msOf = (ms: number, min: number) => min * 60000 + ms;
const avg = (a: number[]) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);
const fmtClock = (s: number) => {
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
};

export interface LapClosed { lap: number; timeMs: number; valid: boolean; personalBest: boolean; sessionBest: boolean }

export interface StateHooks {
  onEvent?(ev: GameEvent, s: TelemetryState): void;
  onLapClosed?(info: LapClosed, s: TelemetryState): void;
  onSessionStart?(s: TelemetryState): void;
}

export class TelemetryState {
  hooks: StateHooks = {};
  settings: Pick<Settings, 'deltaRef' | 'pitLossS'> = { deltaRef: 'best', pitLossS: 21.5 };
  alltimeRef: Trace | null = null;
  onAlltimeCandidate?: (trackId: number, trace: Trace) => void;

  sessionUID: string | null = null;
  session: SessionData | null = null;
  playerIdx = 0;
  numActiveCars = 0;
  finalRows: Extract<Packet, { id: PacketId.FinalClassification }>['classificationData'] | null = null;
  participants: ParticipantData[] = [];
  driver(i: number) { return driverIdentity(this.participants, i, this.playerIdx); }
  lapData: LapDataEntry[] = [];
  telemetry: CarTelemetryData[] = [];
  status: CarStatusData[] = [];
  damage: CarDamageData[] = [];
  motion: CarMotionData[] = [];
  motionEx: MotionExData | null = null;
  setups: CarSetupData[] = [];
  histories = new Map<number, SessionHistoryData>();
  tyreSets: TyreSetData[] = [];
  suggestedGear = 0;
  sessionTime = 0;

  // volta do jogador
  current: Trace | null = null;
  previous: Trace | null = null;
  best: Trace | null = null;
  lastBin: number | null = null;
  lastLapNum = 0;
  lapWasInvalid = false;
  pendingFlashback = false;
  mapPoints: ([number, number] | null)[] = [];
  mapComplete = false;
  /** Traçado medido no jogo numa sessão anterior, já encaixado no guardado. */
  savedMap: Points | null = null;
  onMapMeasured: ((trackId: number, points: Points) => void) | null = null;
  private map: TrackMap | null = null;
  splits = new Splits();
  get lastMini() { return this.splits.previous; }
  get miniState() { return this.splits.current; }


  // histórico por volta
  lapExtras = new Map<number, { fuelUsed: number | null; wear: Wheels | null; compound: number; gapAhead: number | null; gapBehind: number | null; pit: boolean; ersUsed: number; ersHarvest: number }>();
  fuelAtLapStart: number | null = null;
  ersLap = { used: 0, harvest: 0 };
  lapHadPit = false;
  wearHistory: { lap: number; wear: Wheels }[] = [];
  gapHistory: HeavyData['gapHistory'] = [];
  private stintBest: Trace | null = null;
  private fittedSet: number | null = null;
  private changedTyres = false;
  stintCompound = -1;
  stintAge = -1;
  measuredPitLoss: number | null = null;

  // bandeiras
  redFlag = false;
  chequered = false;
  simulatedFlag: FlagState | null = null;

  radio: RadioMessage[] = [];
  private radioId = 1;
  heavyVersion = 0;
  private corners: CornerInfo[] = [];
  private cornersVersion = -1;

  reset(): void {
    const keepHooks = this.hooks;
    const keepSettings = this.settings;
    const keepCb = this.onAlltimeCandidate;
    const keepMap = this.onMapMeasured;
    Object.assign(this, new TelemetryState());
    this.hooks = keepHooks;
    this.settings = keepSettings;
    this.onAlltimeCandidate = keepCb;
    this.onMapMeasured = keepMap;
    this.heavyVersion++;
  }

  /** Início do S2 e do S3 em metros: os do jogo ou, antes de os enviar, os guardados. */
  sectorStarts(): [number, number] {
    const s = this.session;
    if (!s) return [0, 0];
    if (s.sector2LapDistanceStart > 0) return [s.sector2LapDistanceStart, s.sector3LapDistanceStart];
    const f = storedTrack(s.trackId)?.sectors;
    return f ? [f[0] * this.trackLength, f[1] * this.trackLength] : [0, 0];
  }

  get player(): LapDataEntry | undefined { return this.lapData[this.playerIdx]; }
  get trackLength(): number { return this.session?.trackLength || 5000; }

  ingest(p: Packet): void {
    const uid = p.header.sessionUID.toString();
    if (uid !== '0' && uid !== this.sessionUID) {
      this.reset();
      this.sessionUID = uid;
      this.hooks.onSessionStart?.(this);
    }
    this.playerIdx = p.header.playerCarIndex < 22 ? p.header.playerCarIndex : 0;
    this.sessionTime = p.header.sessionTime;

    switch (p.id) {
      case PacketId.Session: {
        const trackChanged = this.session && this.session.trackId !== p.session.trackId;
        this.session = p.session;
        if (trackChanged) { this.mapPoints = []; this.mapComplete = false; this.savedMap = null; this.map = null; }
        break;
      }
      case PacketId.FinalClassification:
        this.finalRows = p.classificationData.slice(0, p.numCars);
        break;
      case PacketId.Participants:
        this.participants = p.participants;
        this.numActiveCars = p.numActiveCars;
        break;
      case PacketId.LapData:
        this.onLapData(p.lapData);
        break;
      case PacketId.CarTelemetry:
        this.telemetry = p.carTelemetryData;
        this.suggestedGear = p.suggestedGear;
        this.sample();
        break;
      case PacketId.CarStatus: {
        const old = this.status[this.playerIdx];
        this.status = p.carStatusData;
        const next = this.status[this.playerIdx];
        if (old && next && (next.actualTyreCompound !== old.actualTyreCompound ||
            next.visualTyreCompound !== old.visualTyreCompound || next.tyresAgeLaps < old.tyresAgeLaps)) {
          this.startStint();
        }
        break;
      }
      case PacketId.CarDamage: this.damage = p.carDamageData; break;
      case PacketId.Motion: this.motion = p.carMotionData; break;
      case PacketId.MotionEx: this.motionEx = p.motionEx; break;
      case PacketId.CarSetups: this.setups = p.carSetups; break;
      case PacketId.SessionHistory: this.histories.set(p.history.carIdx, p.history); break;
      case PacketId.TyreSets:
        if (p.carIdx === this.playerIdx) {
          this.tyreSets = p.tyreSetData;
          if (p.fittedIdx < p.tyreSetData.length) {
            if (this.fittedSet !== null && this.fittedSet !== p.fittedIdx) this.startStint();
            this.fittedSet = p.fittedIdx;
          }
        }
        break;
      case PacketId.Event: this.onEvent(p.event); break;
      default: break;
    }
  }

  private steward: Snapshot['steward'] = null;

  previewPenalty() {
    this.onEvent({ code: 'PENA', penaltyType: 4, infringementType: 7, time: 5,
      vehicleIdx: this.playerIdx, otherVehicleIdx: 255, lapNum: this.lastLapNum, placesGained: 0 });
  }

  private onEvent(ev: GameEvent): void {
    if (ev.code === 'PENA' && 'vehicleIdx' in ev && ev.vehicleIdx === this.playerIdx) {
      const reasons: Record<number, string> = {
        3: 'Colisão', 4: 'Colisão', 7: 'Ganho de tempo ao cortar a curva',
        8: 'Ultrapassagem fora de pista', 9: 'Ultrapassagens fora de pista',
        10: 'Linha de saída das boxes', 11: 'Bandeiras azuis ignoradas', 12: 'Bandeiras amarelas ignoradas',
      };
      const decisions: Record<number, string> = {
        0: 'Drive-through', 1: 'Stop & go', 2: 'Penalização na grelha', 3: 'Lembrete',
        4: 'Penalização no tempo', 5: 'Advertência', 6: 'Desclassificação', 10: 'Volta invalidada',
      };
      const decision = ev.penaltyType === 4 && ev.time ? `+${ev.time} s` : decisions[ev.penaltyType] ?? 'Decisão';
      const reason = reasons[ev.infringementType] ?? `Infração ${ev.infringementType}`;
      this.steward = { at: Date.now(), decision, reason };
    }
    switch (ev.code) {
      case 'FLBK': this.pendingFlashback = true; break;
      case 'RDFL': this.redFlag = true; break;
      case 'LGOT': case 'SSTA': this.redFlag = false; break;
      case 'CHQF': this.chequered = true; break;
      case 'SEND': this.chequered = true; break;
    }
    this.hooks.onEvent?.(ev, this);
  }

  private onLapData(all: LapDataEntry[]): void {
    const prevPlayer = this.player;
    this.lapData = all;
    if (this.session) this.splits.update(all, this.playerIdx, this.trackLength, ...this.sectorStarts());
    const me = this.player;
    if (!me) return;
    const lapNum = me.currentLapNum;
    if (me.pitStatus !== 0) this.lapHadPit = true;

    if (this.pendingFlashback) {
      this.pendingFlashback = false;
      if (this.current && lapNum === this.current.lap) {
        truncate(this.current, binOf(me.lapDistance) + 1);
        this.lastBin = null;
      } else if (lapNum !== this.lastLapNum) {
        this.resetTrace(lapNum);
        this.lastBin = null;
        this.lastLapNum = lapNum;
      }
    }

    if (this.lastLapNum === 0) {
      this.lastLapNum = lapNum;
      this.resetTrace(lapNum);
      this.fuelAtLapStart = this.status[this.playerIdx]?.fuelInTank ?? null;
    } else if (lapNum === this.lastLapNum + 1) {
      this.closeLap(me.lastLapTimeInMS, !this.lapWasInvalid);
      this.lastLapNum = lapNum;
      this.lapWasInvalid = false;
      this.resetTrace(lapNum);
      this.lastBin = null;
    } else if (lapNum !== this.lastLapNum) {
      // Mudança brusca (reinício, flashback longo): recomeça sem fechar a volta.
      this.lastLapNum = lapNum;
      this.resetTrace(lapNum);
      this.lastBin = null;
      this.lapWasInvalid = false;
    }

    if (me.currentLapInvalid) this.lapWasInvalid = true;
    if (prevPlayer && prevPlayer.driverStatus !== me.driverStatus && me.driverStatus === 0) {
      // Na garagem: a próxima volta começa de novo.
      this.lapWasInvalid = false;
    }
  }

  private startStint() {
    this.stintBest = null;
    this.changedTyres = true;
    this.heavyVersion++;
  }

  private resetTrace(lap: number) {
    this.changedTyres = false;
    this.current = emptyTrace(lap, this.trackLength);
  }

  private sample(): void {
    const me = this.player;
    const tel = this.telemetry[this.playerIdx];
    if (!me || !tel || !this.current || me.lapDistance < 0) return;
    const bin = binOf(me.lapDistance);
    const mo = this.motion[this.playerIdx];
    const st = this.status[this.playerIdx];
    const ex = this.motionEx;
    const s: Sample = {
      // tempo no metro exato da amostra, não onde o pacote apanhou o carro: sem isto o delta treme ±40 ms
      t: Math.max(0, me.currentLapTimeInMS - (tel.speed > 20 ? ((me.lapDistance - bin * TRACE_STEP) / (tel.speed / 3.6)) * 1000 : 0)),
      speed: tel.speed,
      throttle: tel.throttle * 100,
      brake: tel.brake * 100,
      gear: tel.gear,
      steer: tel.steer,
      ers: st ? (st.ersStoreEnergy / 4e6) * 100 : 0,
      tFL: tel.tyresSurfaceTemperature[2], tFR: tel.tyresSurfaceTemperature[3],
      tRL: tel.tyresSurfaceTemperature[0], tRR: tel.tyresSurfaceTemperature[1],
      latG: mo?.gForceLateral ?? 0, lonG: mo?.gForceLongitudinal ?? 0,
      slipF: ex ? (Math.abs(ex.wheelSlipAngle[2]) + Math.abs(ex.wheelSlipAngle[3])) / 2 : 0,
      slipR: ex ? (Math.abs(ex.wheelSlipAngle[0]) + Math.abs(ex.wheelSlipAngle[1])) / 2 : 0,
      iFL: tel.tyresInnerTemperature[2], iFR: tel.tyresInnerTemperature[3], iRL: tel.tyresInnerTemperature[0], iRR: tel.tyresInnerTemperature[1],
      bFL: tel.brakesTemperature[2], bFR: tel.brakesTemperature[3], bRL: tel.brakesTemperature[0], bRR: tel.brakesTemperature[1],
      hF: ex ? ex.frontAeroHeight * 1000 : 0, hR: ex ? ex.rearAeroHeight * 1000 : 0,
    };
    if (st) {
      this.ersLap.used = Math.max(this.ersLap.used, st.ersDeployedThisLap);
      this.ersLap.harvest = Math.max(this.ersLap.harvest, st.ersHarvestedThisLapMGUK + st.ersHarvestedThisLapMGUH);
    }
    if (this.lastBin !== null && bin < this.lastBin - 40) return; // amostra fora de ordem
    record(this.current, bin, s, this.lastBin);
    if (mo && !this.mapComplete && me.driverStatus !== 0) {
      while (this.mapPoints.length <= bin) this.mapPoints.push(null);
      this.mapPoints[bin] = [mo.worldPositionX, mo.worldPositionZ];
    }
    this.lastBin = bin;
  }

  private closeLap(timeMs: number, valid: boolean): void {
    const tr = this.current;
    const me = this.player;
    const st = this.status[this.playerIdx];
    const dmg = this.damage[this.playerIdx];
    if (!tr) return;
    tr.timeMs = timeMs;
    tr.valid = valid;
    const cov = coverage(tr);
    const usable = timeMs > 0 && cov > 0.85;
    const bestBefore = this.best?.timeMs ?? null;
    const personalBest = usable && valid && (bestBefore === null || timeMs < bestBefore);
    if (personalBest) this.best = tr;
    if (usable && valid && !this.changedTyres && !this.lapHadPit && timeMs < (this.stintBest?.timeMs ?? Infinity)) {
      this.stintBest = tr;
    }
    if (usable) this.previous = tr;
    if (usable && valid && this.session && (!this.alltimeRef?.timeMs || timeMs < this.alltimeRef.timeMs)) {
      this.alltimeRef = tr;
      this.onAlltimeCandidate?.(this.session.trackId, tr);
    }
    // traçado completo a partir da primeira volta bem registada
    if (!this.mapComplete && this.lapHadPit) this.mapPoints = [];
    else if (!this.mapComplete && cov > 0.9) {
      const filled = this.mapPoints.filter(Boolean).length;
      if (filled / Math.max(1, this.trackLength / TRACE_STEP) > 0.9) { this.mapComplete = true; this.keepMap(); }
    }
    // combustível, desgaste e gaps desta volta
    const fuelNow = st?.fuelInTank ?? null;
    const fuelUsed = this.fuelAtLapStart !== null && fuelNow !== null && this.fuelAtLapStart > fuelNow ? this.fuelAtLapStart - fuelNow : null;
    this.fuelAtLapStart = fuelNow;
    const wear = dmg ? ui(dmg.tyresWear) : null;
    const compound = st?.visualTyreCompound ?? 0;
    const age = st?.tyresAgeLaps ?? 0;
    if (compound !== this.stintCompound || age < this.stintAge) this.wearHistory = [];
    this.stintCompound = compound;
    this.stintAge = age;
    if (wear && !this.lapHadPit) this.wearHistory.push({ lap: tr.lap, wear });
    const gaps = this.gapsAround();
    this.gapHistory.push({ lap: tr.lap, ahead: gaps.ahead, behind: gaps.behind, codeAhead: gaps.codeAhead, codeBehind: gaps.codeBehind });
    if (this.gapHistory.length > 120) this.gapHistory.shift();
    this.lapExtras.set(tr.lap, { fuelUsed, wear, compound, gapAhead: gaps.ahead, gapBehind: gaps.behind, pit: this.lapHadPit, ersUsed: this.ersLap.used / 1e6, ersHarvest: this.ersLap.harvest / 1e6 });
    this.ersLap = { used: 0, harvest: 0 };
    this.lapHadPit = me ? me.pitStatus !== 0 : false;
    this.measurePitLoss();
    this.heavyVersion++;

    const sessionBest = personalBest && (this.sessionBestLap() === null || timeMs <= (this.sessionBestLap() ?? Infinity));
    this.hooks.onLapClosed?.({ lap: tr.lap, timeMs, valid, personalBest, sessionBest }, this);
  }

  private measurePitLoss(): void {
    const laps = [...this.lapExtras.entries()].sort((a, b) => a[0] - b[0]);
    const times = new Map(this.previousLapTimes());
    const clean = laps.filter(([n, e]) => !e.pit && times.get(n)).map(([n]) => times.get(n)!);
    if (clean.length < 3) return;
    const sorted = [...clean].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    // grupos consecutivos de voltas com paragem
    let group: number[] = [];
    const losses: number[] = [];
    for (const [n, e] of laps) {
      if (e.pit && times.get(n)) group.push(times.get(n)!);
      else if (group.length) { losses.push(group.reduce((s, v) => s + v - median, 0)); group = []; }
    }
    const valid = losses.filter((l) => l > 8000 && l < 60000);
    if (valid.length) this.measuredPitLoss = avg(valid) / 1000;
  }

  private previousLapTimes(): [number, number][] {
    const h = this.histories.get(this.playerIdx);
    if (!h) return [];
    const out: [number, number][] = [];
    for (let i = 0; i < h.numLaps; i++) {
      const l = h.lapHistoryData[i];
      if (l && l.lapTimeInMS > 0) out.push([i + 1, l.lapTimeInMS]);
    }
    return out;
  }

  sessionBestLap(): number | null {
    let best: number | null = null;
    for (const h of this.histories.values()) {
      const n = h.bestLapTimeLapNum;
      const t = n > 0 ? h.lapHistoryData[n - 1]?.lapTimeInMS : 0;
      if (t && t > 0 && (best === null || t < best)) best = t;
    }
    return best;
  }

  private sessionBestSectors(): [number | null, number | null, number | null] {
    const best: [number | null, number | null, number | null] = [null, null, null];
    for (const h of this.histories.values()) {
      const picks = [h.bestSector1LapNum, h.bestSector2LapNum, h.bestSector3LapNum];
      picks.forEach((n, i) => {
        const l = n > 0 ? h.lapHistoryData[n - 1] : null;
        if (!l) return;
        const v = i === 0 ? msOf(l.sector1TimeMSPart, l.sector1TimeMinutesPart) : i === 1 ? msOf(l.sector2TimeMSPart, l.sector2TimeMinutesPart) : msOf(l.sector3TimeMSPart, l.sector3TimeMinutesPart);
        if (v > 0 && (best[i] === null || v < best[i]!)) best[i] = v;
      });
    }
    return best;
  }

  gapsAround(): { ahead: number | null; behind: number | null; codeAhead: string | null; codeBehind: string | null; colorAhead: string | null; colorBehind: string | null } {
    const me = this.player;
    const none = { ahead: null, behind: null, codeAhead: null, codeBehind: null, colorAhead: null, colorBehind: null };
    if (!me || !me.carPosition || me.resultStatus !== 2 || this.finalRows) return none;
    const kind = sessionKind(this.session?.sessionType ?? 0);
    const find = (pos: number) => this.lapData.findIndex((l, i) => i < Math.max(this.numActiveCars, 1) + 2 && l.carPosition === pos && l.resultStatus === 2);
    const ia = find(me.carPosition - 1);
    const ib = find(me.carPosition + 1);
    let ahead: number | null = null;
    let behind: number | null = null;
    if (kind === 'corrida') {
      if (ia >= 0) ahead = msOf(me.deltaToCarInFrontMSPart, me.deltaToCarInFrontMinutesPart);
      if (ib >= 0) { const b = this.lapData[ib]; behind = msOf(b.deltaToCarInFrontMSPart, b.deltaToCarInFrontMinutesPart); }
    } else {
      const mine = this.bestOf(this.playerIdx);
      if (ia >= 0 && mine) { const o = this.bestOf(ia); if (o) ahead = mine - o; }
      if (ib >= 0 && mine) { const o = this.bestOf(ib); if (o) behind = o - mine; }
    }
    const meta = (i: number) => (i >= 0 ? { code: this.driver(i).code, color: team(this.participants[i]?.teamId ?? -1).color } : null);
    const a = meta(ia);
    const b = meta(ib);
    return { ahead, behind, codeAhead: a?.code ?? null, codeBehind: b?.code ?? null, colorAhead: a?.color ?? null, colorBehind: b?.color ?? null };
  }

  private bestOf(idx: number): number | null {
    const h = this.histories.get(idx);
    if (!h || !h.bestLapTimeLapNum) return null;
    const t = h.lapHistoryData[h.bestLapTimeLapNum - 1]?.lapTimeInMS;
    return t && t > 0 ? t : null;
  }

  // ---------- Bandeiras ----------
  flag(): { flag: FlagState; sector: number | null; message: string; zones: { start: number; end: number }[] } {
    const s = this.session;
    const zones: { start: number; end: number }[] = [];
    if (s) {
      const n = Math.min(s.numMarshalZones, 21);
      for (let i = 0; i < n; i++) {
        if (s.marshalZones[i].zoneFlag === 3) zones.push({ start: s.marshalZones[i].zoneStart, end: i + 1 < n ? s.marshalZones[i + 1].zoneStart : 1 });
      }
    }
    const sectorOf = (frac: number) => {
      if (!s) return 1;
      const d = frac * s.trackLength;
      return d >= s.sector3LapDistanceStart ? 3 : d >= s.sector2LapDistanceStart ? 2 : 1;
    };
    if (this.simulatedFlag) {
      const f = this.simulatedFlag;
      return { flag: f, sector: f === 'yellow' ? 2 : null, message: flagMessage(f, 2), zones: f === 'yellow' ? [{ start: 0.42, end: 0.55 }] : [] };
    }
    if (this.redFlag) return { flag: 'red', sector: null, message: flagMessage('red', null), zones };
    if (this.chequered) return { flag: 'chequered', sector: null, message: flagMessage('chequered', null), zones };
    if (s?.safetyCarStatus === 1) return { flag: 'sc', sector: null, message: flagMessage('sc', null), zones };
    if (s?.safetyCarStatus === 2) return { flag: 'vsc', sector: null, message: flagMessage('vsc', null), zones };
    const fia = this.status[this.playerIdx]?.vehicleFiaFlags;
    if (zones.length || fia === 3) {
      const sector = zones.length ? sectorOf(zones[0].start) : null;
      return { flag: 'yellow', sector, message: flagMessage('yellow', sector), zones };
    }
    if (fia === 2) return { flag: 'blue', sector: null, message: flagMessage('blue', null), zones };
    return { flag: 'green', sector: null, message: flagMessage('green', null), zones };
  }

  // ---------- Snapshot ----------
  sessionInfo(): SessionInfo | null {
    const s = this.session;
    if (!s) return null;
    const track = TRACKS[s.trackId] ?? { name: 'Pista ' + s.trackId, short: '---', country: '' };
    const f = this.flag();
    const forecast = s.weatherForecastSamples
      .slice(0, Math.min(64, s.numWeatherForecastSamples))
      .filter((w) => w.sessionType === s.sessionType)
      .map((w) => ({ offsetMin: w.timeOffset, weather: w.weather, rain: w.rainPercentage, trackTemp: w.trackTemperature, airTemp: w.airTemperature }));
    return {
      uid: this.sessionUID ?? '',
      type: s.sessionType,
      kind: sessionKind(s.sessionType),
      name: SESSION_NAMES[s.sessionType] ?? 'Sessão',
      trackId: s.trackId,
      trackName: track.name,
      trackShort: track.short,
      trackLength: s.trackLength,
      totalLaps: s.totalLaps,
      timeLeft: s.sessionTimeLeft,
      duration: s.sessionDuration,
      weather: s.weather,
      trackTemp: s.trackTemperature,
      airTemp: s.airTemperature,
      forecast,
      safetyCar: s.safetyCarStatus,
      flag: f.flag,
      flagSector: f.sector,
      flagMessage: f.message,
      yellowZones: f.zones,
      pitWindow: s.pitStopWindowIdealLap > 0 ? { ideal: s.pitStopWindowIdealLap, latest: s.pitStopWindowLatestLap, rejoin: s.pitStopRejoinPosition } : null,
      paused: !!s.gamePaused,
      sector2Start: this.sectorStarts()[0],
      sector3Start: this.sectorStarts()[1],
      pitSpeedLimit: s.pitSpeedLimit,
      formula: s.formula,
    };
  }

  tower(): CarRow[] {
    const n = this.numActiveCars || this.lapData.filter((l) => l.carPosition > 0).length;
    const kind = sessionKind(this.session?.sessionType ?? 0);
    const rows: CarRow[] = [];
    for (let i = 0; i < Math.min(22, this.finalRows?.length ?? this.lapData.length); i++) {
      const l = this.lapData[i];
      const p = this.participants[i];
      const final = this.finalRows?.[i];
      const result = final?.resultStatus ?? l?.resultStatus;
      const pos = final?.position ?? l?.carPosition;
      if (!pos || !result || result < 2 || (!final && i >= n && !p?.name)) continue;
      const tm = team(p?.teamId ?? -1);
      const st = this.status[i];
      const tel = this.telemetry[i];
      const mo = this.motion[i];
      const status: CarRow['status'] = result === 4 ? 'dnf' : result === 7 ? 'ret' : result === 6 ? 'nc'
        : result === 5 ? 'dsq' : result === 3 ? 'fin' : l?.driverStatus === 0 ? 'garage'
        : l?.driverStatus === 2 ? 'in' : l?.driverStatus === 3 ? 'out' : 'run';
      const racing = !final && result === 2;
      rows.push({
        idx: i, pos, points: final?.points, ...this.driver(i), team: tm.name,
        color: this.liveryColor(i), number: p?.raceNumber ?? 0, isPlayer: i === this.playerIdx, lap: final?.numLaps ?? l.currentLapNum,
        gapLeaderMs: racing && kind === 'corrida' ? msOf(l.deltaToRaceLeaderMSPart, l.deltaToRaceLeaderMinutesPart) : null,
        intervalMs: racing && kind === 'corrida' ? msOf(l.deltaToCarInFrontMSPart, l.deltaToCarInFrontMinutesPart) : null,
        bestLapMs: (final?.bestLapTimeInMS ?? this.bestOf(i)) || null, lastLapMs: l?.lastLapTimeInMS || null,
        compound: st?.visualTyreCompound ?? 0, tyreAge: st?.tyresAgeLaps ?? 0,
        pit: !racing ? null : l.pitStatus === 2 ? 'BOX' : l.pitStatus === 1 ? 'PIT' : null, drs: racing && tel?.drs === 1, status,
        lapFraction: l && this.trackLength ? Math.max(0, Math.min(1, l.lapDistance / this.trackLength)) : 0,
        x: mo?.worldPositionX ?? 0, z: mo?.worldPositionZ ?? 0, penaltiesSec: final?.penaltiesTime ?? l.penalties, numPitStops: final?.numPitStops ?? l.numPitStops,
      });
    }
    rows.sort((a, b) => a.pos - b.pos);
    if (kind !== 'corrida') {
      const leader = rows.find((r) => r.bestLapMs)?.bestLapMs ?? null;
      let prev: number | null = null;
      for (const r of rows) {
        r.gapLeaderMs = r.bestLapMs && leader ? r.bestLapMs - leader : null;
        r.intervalMs = r.bestLapMs && prev ? r.bestLapMs - prev : null;
        if (r.bestLapMs) prev = r.bestLapMs;
      }
    } else if (rows[0]) { rows[0].gapLeaderMs = 0; rows[0].intervalMs = 0; }
    return rows;
  }

  private liveryColor(i: number): string {
    const p = this.participants[i];
    if (!p) return '#9a9ab0';
    const t = team(p.teamId);
    if (p.teamId <= 9 || (p.teamId >= 185 && p.teamId <= 194)) return t.color;
    const c = p.liveryColours?.slice(0, p.numColours).find((rgb) => Math.max(rgb.red, rgb.green, rgb.blue) >= 120);
    return c ? '#' + [c.red, c.green, c.blue].map((v) => v.toString(16).padStart(2, '0')).join('') : t.color;
  }

  carLive(): CarLive | null {
    const i = this.playerIdx;
    const tel = this.telemetry[i];
    if (!tel) return null;
    const st = this.status[i];
    const dm = this.damage[i];
    const mo = this.motion[i];
    const ex = this.motionEx;
    const set = this.setups[i];
    const zero: Wheels = [0, 0, 0, 0];
    const usage = [...this.lapExtras.values()].map((e) => e.fuelUsed).filter((v): v is number => v !== null && v > 0.2 && v < 5);
    const fuelPerLap = usage.length ? avg(usage.slice(-3)) : null;
    const me = this.player;
    const s = this.session;
    let fuelTarget: number | null = null;
    if (st && me && s && s.totalLaps > 0 && sessionKind(s.sessionType) === 'corrida') {
      const remaining = s.totalLaps - me.currentLapNum + 1 - me.lapDistance / Math.max(1, s.trackLength);
      if (remaining > 0.2) fuelTarget = st.fuelInTank / remaining;
    }
    return {
      speed: tel.speed, throttle: tel.throttle, brake: tel.brake, steer: tel.steer, clutch: tel.clutch, gear: tel.gear,
      rpm: tel.engineRPM, maxRpm: st?.maxRPM ?? 13000, revPct: tel.revLightsPercent, revBits: tel.revLightsBitValue,
      drs: tel.drs === 1, drsAllowed: st?.drsAllowed === 1, drsDistance: st?.drsActivationDistance ?? 0, suggestedGear: this.suggestedGear,
      ersPct: st ? (st.ersStoreEnergy / 4e6) * 100 : 0, ersStoreJ: st?.ersStoreEnergy ?? 0, ersMode: st?.ersDeployMode ?? 0,
      ersDeployedLapJ: st?.ersDeployedThisLap ?? 0, ersHarvestKJ: st?.ersHarvestedThisLapMGUK ?? 0, ersHarvestHJ: st?.ersHarvestedThisLapMGUH ?? 0,
      powerIce: st?.enginePowerICE ?? 0, powerMguk: st?.enginePowerMGUK ?? 0,
      fuelKg: st?.fuelInTank ?? 0, fuelCapacity: st?.fuelCapacity ?? 110, fuelLapsMargin: st?.fuelRemainingLaps ?? 0, fuelMix: st?.fuelMix ?? 1,
      fuelPerLap, fuelTargetPerLap: fuelTarget,
      brakeBias: st?.frontBrakeBias ?? set?.brakeBias ?? 0, tc: st?.tractionControl ?? 0, abs: st?.antiLockBrakes ?? 0,
      pitLimiter: st?.pitLimiterStatus === 1, engineTemp: tel.engineTemperature,
      compoundActual: st?.actualTyreCompound ?? 0, compoundVisual: st?.visualTyreCompound ?? 0, tyreAge: st?.tyresAgeLaps ?? 0,
      tyreSurface: ui(tel.tyresSurfaceTemperature), tyreInner: ui(tel.tyresInnerTemperature), tyrePressure: ui(tel.tyresPressure),
      brakeTemp: ui(tel.brakesTemperature),
      tyreWear: dm ? ui(dm.tyresWear) : zero, tyreDamage: dm ? ui(dm.tyresDamage) : zero, brakeDamage: dm ? ui(dm.brakesDamage) : zero,
      tyreBlisters: dm ? ui(dm.tyreBlisters) : zero,
      damage: {
        fwl: dm?.frontLeftWingDamage ?? 0, fwr: dm?.frontRightWingDamage ?? 0, rw: dm?.rearWingDamage ?? 0, floor: dm?.floorDamage ?? 0,
        diffuser: dm?.diffuserDamage ?? 0, sidepod: dm?.sidepodDamage ?? 0, gearbox: dm?.gearBoxDamage ?? 0, engine: dm?.engineDamage ?? 0,
        drsFault: dm?.drsFault === 1, ersFault: dm?.ersFault === 1,
      },
      pu: {
        ice: dm?.engineICEWear ?? 0, mguh: dm?.engineMGUHWear ?? 0, mguk: dm?.engineMGUKWear ?? 0, es: dm?.engineESWear ?? 0,
        ce: dm?.engineCEWear ?? 0, tc: dm?.engineTCWear ?? 0, blown: dm?.engineBlown === 1, seized: dm?.engineSeized === 1,
      },
      g: { lat: mo?.gForceLateral ?? 0, lon: mo?.gForceLongitudinal ?? 0, vert: mo?.gForceVertical ?? 0 },
      slipRatio: ex ? ui(ex.wheelSlipRatio) : zero, slipAngle: ex ? ui(ex.wheelSlipAngle) : zero,
      wheelLoad: ex ? ui(ex.wheelVertForce) : zero, suspension: ex ? ui(ex.suspensionPosition) : zero,
      aero: { frontHeight: ex?.frontAeroHeight ?? 0, rearHeight: ex?.rearAeroHeight ?? 0, frontRoll: ex?.frontRollAngle ?? 0, rearRoll: ex?.rearRollAngle ?? 0, pitch: ex?.chassisPitch ?? 0 },
      x: mo?.worldPositionX ?? 0, z: mo?.worldPositionZ ?? 0, yaw: mo?.yaw ?? 0,
    };
  }

  private get useStint() {
    return this.settings.deltaRef === 'stint' ||
      (this.settings.deltaRef === 'best' && sessionKind(this.session?.sessionType ?? 0) === 'corrida');
  }

  reference(): Trace | null {
    if (this.useStint) return this.stintBest;
    if (this.settings.deltaRef === 'previous') return this.previous;
    if (this.settings.deltaRef === 'alltime') return this.alltimeRef ?? this.best;
    return this.best;
  }

  lapState(): LapState | null {
    const me = this.player;
    if (!me) return null;
    const h = this.histories.get(this.playerIdx);
    const sectorMs: LapState['sectorMs'] = [
      me.sector >= 1 ? msOf(me.sector1TimeMSPart, me.sector1TimeMinutesPart) : null,
      me.sector >= 2 ? msOf(me.sector2TimeMSPart, me.sector2TimeMinutesPart) : null,
      null,
    ];
    const bestSectors: LapState['bestSectors'] = [null, null, null];
    if (h) {
      [h.bestSector1LapNum, h.bestSector2LapNum, h.bestSector3LapNum].forEach((n, i) => {
        const l = n > 0 ? h.lapHistoryData[n - 1] : null;
        if (!l) return;
        const v = i === 0 ? msOf(l.sector1TimeMSPart, l.sector1TimeMinutesPart) : i === 1 ? msOf(l.sector2TimeMSPart, l.sector2TimeMinutesPart) : msOf(l.sector3TimeMSPart, l.sector3TimeMinutesPart);
        if (v > 0) bestSectors[i] = v;
      });
    }
    const ref = this.reference();
    let deltaMs: number | null = null;
    if (ref && this.current && me.lapDistance > 0) {
      // tempo da referência no ponto exato, entre as duas amostras vizinhas
      const x = me.lapDistance / TRACE_STEP, i = Math.floor(x);
      const from = valueAt(ref.t, i), to = ref.t[i + 1] ?? from;
      const rt = from !== null && to !== null ? from + (to - from) * (x - i) : null;
      if (rt !== null) deltaMs = Math.round(me.currentLapTimeInMS - rt);
    }
    const refLapMs = ref?.timeMs ?? null;
    const gaps = this.gapsAround();
    const bestLapNum = h?.bestLapTimeLapNum || null;
    const refLabel = this.useStint ? 'Melhor do stint' : this.settings.deltaRef === 'previous' ? 'Volta anterior' : this.settings.deltaRef === 'alltime' && this.alltimeRef ? 'Melhor de sempre' : 'Melhor volta';
    return {
      num: me.currentLapNum,
      currentMs: me.currentLapTimeInMS,
      lastMs: me.lastLapTimeInMS || null,
      bestMs: this.bestOf(this.playerIdx),
      bestLapNum,
      sector: me.sector + 1,
      sectorMs,
      bestSectors,
      sessionBestSectors: this.sessionBestSectors(),
      sessionBestLapMs: this.sessionBestLap(),
      invalid: me.currentLapInvalid === 1,
      lapDistance: me.lapDistance,
      lapFraction: Math.max(0, Math.min(1, me.lapDistance / this.trackLength)),
      deltaMs,
      predictedMs: deltaMs !== null && refLapMs ? refLapMs + deltaMs : null,
      refLap: ref?.lap ?? null,
      refLapMs,
      refLabel,
      position: me.carPosition,
      carsOnTrack: this.numActiveCars,
      gridPosition: me.gridPosition,
      gapAheadMs: gaps.ahead, gapBehindMs: gaps.behind, codeAhead: gaps.codeAhead, codeBehind: gaps.codeBehind,
      colorAhead: gaps.colorAhead, colorBehind: gaps.colorBehind,
      pitStops: me.numPitStops,
      penaltiesSec: me.penalties,
      warnings: me.totalWarnings,
      cornerWarnings: me.cornerCuttingWarnings,
      pitStatus: me.pitStatus,
      driverStatus: me.driverStatus,
      miniSectors: this.miniState.slice(),
      previousMini: this.lastMini.slice(),
      previousLap: this.splits.previousLap,
    };
  }

  lapRecords(): LapRecord[] {
    const h = this.histories.get(this.playerIdx);
    if (!h) return [];
    const out: LapRecord[] = [];
    for (let i = 0; i < Math.min(h.numLaps, 100); i++) {
      const l = h.lapHistoryData[i];
      if (!l || !l.lapTimeInMS) continue;
      const e = this.lapExtras.get(i + 1);
      out.push({
        n: i + 1, timeMs: l.lapTimeInMS,
        s1: msOf(l.sector1TimeMSPart, l.sector1TimeMinutesPart), s2: msOf(l.sector2TimeMSPart, l.sector2TimeMinutesPart),
        s3: msOf(l.sector3TimeMSPart, l.sector3TimeMinutesPart), valid: (l.lapValidBitFlags & 0x01) === 1,
        compound: e?.compound, fuelUsed: e?.fuelUsed ?? null, wear: e?.wear ?? null, gapAhead: e?.gapAhead ?? null, gapBehind: e?.gapBehind ?? null,
        ersUsedMJ: e?.ersUsed ?? null, ersHarvestMJ: e?.ersHarvest ?? null, pit: e?.pit ?? false,
      });
    }
    return out;
  }

  stints(): StintInfo[] {
    const h = this.histories.get(this.playerIdx);
    if (!h) return [];
    const out: StintInfo[] = [];
    let start = 1;
    for (let i = 0; i < Math.min(h.numTyreStints, 8); i++) {
      const s = h.tyreStintsHistoryData[i];
      const end = s.endLap === 255 ? null : s.endLap;
      out.push({ n: i + 1, startLap: start, endLap: end, compound: s.tyreVisualCompound, actual: s.tyreActualCompound });
      if (end) start = end + 1;
    }
    return out;
  }

  tyreSetInfo(): TyreSetInfo[] {
    return this.tyreSets
      .map((t, idx) => ({ idx, actual: t.actualTyreCompound, visual: t.visualTyreCompound, wear: t.wear, available: t.available === 1, fitted: t.fitted === 1, lapDelta: t.lapDeltaTime, usableLife: t.usableLife, recommended: t.recommendedSession }))
      .filter((t) => t.visual > 0);
  }

  setupInfo(): CarSetupInfo | null {
    const s = this.setups[this.playerIdx];
    if (!s) return null;
    return {
      frontWing: s.frontWing, rearWing: s.rearWing, onThrottle: s.onThrottle, offThrottle: s.offThrottle,
      frontCamber: s.frontCamber, rearCamber: s.rearCamber, frontToe: s.frontToe, rearToe: s.rearToe,
      frontSuspension: s.frontSuspension, rearSuspension: s.rearSuspension, frontAntiRollBar: s.frontAntiRollBar, rearAntiRollBar: s.rearAntiRollBar,
      frontRideHeight: s.frontSuspensionHeight, rearRideHeight: s.rearSuspensionHeight, brakePressure: s.brakePressure, brakeBias: s.brakeBias,
      engineBraking: s.engineBraking,
      tyrePressure: [s.frontLeftTyrePressure, s.frontRightTyrePressure, s.rearLeftTyrePressure, s.rearRightTyrePressure],
      ballast: s.ballast, fuelLoad: s.fuelLoad,
    };
  }

  /** Volta em que o pneu mais gasto chega aos 70%, pela tendência das últimas voltas. */
  tyreLimitLap(limit = 70): number | null {
    const h = this.wearHistory.slice(-6);
    if (h.length < 2) return null;
    let worst: number | null = null;
    for (let w = 0; w < 4; w++) {
      const first = h[0], last = h[h.length - 1];
      const rate = (last.wear[w] - first.wear[w]) / Math.max(1, last.lap - first.lap);
      if (rate <= 0.05) continue;
      const lap = last.lap + Math.ceil((limit - last.wear[w]) / rate);
      if (worst === null || lap < worst) worst = lap;
    }
    return worst;
  }

  strategy(): StrategyInfo | null {
    const s = this.session;
    const me = this.player;
    if (!s || !me) return null;
    const flag = this.flag().flag;
    const cheapStop = flag === 'sc' || flag === 'vsc' || flag === 'red' ? flag : null;
    const base = this.measuredPitLoss ?? this.settings.pitLossS;
    const effective = cheapStop === 'red' ? 0 : cheapStop === 'sc' ? base * 0.55 : cheapStop === 'vsc' ? base * 0.72 : base;
    let rejoinPos: number | null = null;
    let rejoinBehind: string | null = null;
    if (sessionKind(s.sessionType) === 'corrida') {
      const rows = this.tower().filter((r) => ['run','in','out','garage'].includes(r.status));
      const mine = rows.find((r) => r.isPlayer);
      if (mine && mine.gapLeaderMs !== null) {
        const target = mine.gapLeaderMs + effective * 1000;
        const ahead = rows.filter((r) => !r.isPlayer && r.gapLeaderMs !== null && r.gapLeaderMs <= target);
        rejoinPos = ahead.length + 1;
        rejoinBehind = ahead.length ? ahead[ahead.length - 1].code : null;
      }
    }
    const windowOpen = s.pitStopWindowIdealLap > 0 && me.currentLapNum >= s.pitStopWindowIdealLap && me.currentLapNum <= s.pitStopWindowLatestLap;
    return { pitLossS: base, pitLossMeasured: this.measuredPitLoss !== null, rejoinPos, rejoinBehind, windowOpen, cheapStop, effectiveLossS: effective, tyreLimitLap: this.tyreLimitLap() };
  }

  pushRadio(m: Omit<RadioMessage, 'id' | 'at' | 'lap' | 'sessionTime'>): RadioMessage {
    const msg: RadioMessage = { ...m, id: this.radioId++, at: Date.now(), lap: this.player?.currentLapNum ?? 0, sessionTime: fmtClock(this.sessionTime) };
    this.radio.push(msg);
    if (this.radio.length > 40) this.radio.shift();
    return msg;
  }

  snapshot(link: LinkStatus): Snapshot {
    const p = this.participants[this.playerIdx];
    const tm = p ? team(p.teamId) : null;
    return {
      t: Date.now(),
      link,
      session: this.sessionInfo(),
      steward: this.steward && Date.now() - this.steward.at < 8500 ? this.steward : null,
      playerIdx: this.playerIdx,
      team: tm && p ? { name: tm.name, color: this.liveryColor(this.playerIdx), number: p.raceNumber } : null,
      car: this.carLive(),
      lap: this.lapState(),
      laps: this.lapRecords(),
      stints: this.stints(),
      tower: this.tower(),
      tyreSets: this.tyreSetInfo(),
      setup: this.setupInfo(),
      strategy: this.strategy(),
      radio: this.radio.slice(-12),
    };
  }

  /** Pontos medidos nesta sessão, um a cada 10 m; os buracos ficam com o ponto anterior. */
  private measured(): Points | null {
    const first = this.mapPoints.find((p) => !!p);
    if (!first || this.mapPoints.filter(Boolean).length < 20) return null;
    let last = first;
    return this.mapPoints.map((p) => (last = p ?? last)).filter((_, i) => i % 2 === 0);
  }

  /** Primeira volta completa: afina o traçado guardado com as posições reais do jogo. */
  private keepMap(): void {
    const points = this.measured();
    if (!points || !this.session) return;
    const base = storedTrack(this.session.trackId);
    const fit = base ? alignTrack(points, base.points) : null;
    this.savedMap = fit && fit.rms < 60 ? fit.points : points;
    this.map = null;
    this.onMapMeasured?.(this.session.trackId, this.savedMap);
  }

  /** O mapa existe desde o primeiro instante: medido antes no jogo, guardado na app ou, em último caso, a ser desenhado. */
  trackMap(): TrackMap | null {
    if (!this.session) return null;
    const id = this.session.trackId;
    const stored = storedTrack(id);
    const points = this.savedMap ?? stored?.points ?? this.measured();
    if (!points) return null;
    const complete = !!(this.savedMap ?? stored) || this.mapComplete;
    const key = `${id}:${this.savedMap ? 'medido' : stored ? 'guardado' : points.length}`;
    if (this.map?.key === key) return this.map;
    const xs = points.map((p) => p[0]), zs = points.map((p) => p[1]);
    this.map = { key, trackId: id, length: this.trackLength, points, complete, corners: stored?.corners ?? [],
      bounds: { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) } };
    return this.map;
  }

  cornerAnalysis(): CornerInfo[] {
    if (this.cornersVersion === this.heavyVersion) return this.corners;
    this.cornersVersion = this.heavyVersion;
    const ref = this.best ?? this.previous;
    const lap = this.previous;
    if (!ref) { this.corners = []; return this.corners; }
    const official = storedTrack(this.session?.trackId ?? -1)?.corners ?? [];
    this.corners = detectCorners(ref).map((apex, k) => {
      const at = (apex * TRACE_STEP) / this.trackLength;
      const turn = official.reduce<TrackCorner | null>((m, c) => (!m || Math.abs(c.f - at) < Math.abs(m.f - at) ? c : m), null);
      const known = turn && Math.abs(turn.f - at) * this.trackLength < 150 ? turn : null;
      const stats = (tr: Trace | null) => {
        if (!tr) return null;
        let min = Infinity, gear = 0;
        for (let i = Math.max(0, apex - 12); i <= Math.min(tr.speed.length - 1, apex + 12); i++) {
          const v = tr.speed[i];
          if (v !== null && v < min) { min = v; gear = tr.gear[i] ?? 0; }
        }
        let brakeStart: number | null = null;
        for (let i = apex; i > Math.max(0, apex - 400 / TRACE_STEP); i--) {
          const b = tr.brake[i];
          if (b !== null && b > 15) brakeStart = i;
          else if (brakeStart !== null) break;
        }
        const ent = valueAt(tr.t, Math.max(0, apex - 150 / TRACE_STEP));
        const ex = valueAt(tr.t, Math.min(tr.t.length - 1, apex + 100 / TRACE_STEP));
        let sf = 0, sr = 0, n = 0;
        for (let i = Math.max(0, apex - 6); i <= Math.min(tr.slipF.length - 1, apex + 6); i++) {
          if (tr.slipF[i] !== null && tr.slipR[i] !== null) { sf += tr.slipF[i]!; sr += tr.slipR[i]!; n++; }
        }
        return { min: Number.isFinite(min) ? min : 0, gear, brakeDist: brakeStart === null ? null : (apex - brakeStart) * TRACE_STEP, seg: ent !== null && ex !== null ? ex - ent : null, bal: n ? (sf - sr) / n : 0 };
      };
      const a = stats(lap ?? ref)!;
      const b = lap && lap !== ref ? stats(ref) : null;
      const balance: CornerInfo['balance'] = a.bal > 0.012 ? 'sub' : a.bal < -0.012 ? 'sobre' : 'neutro';
      return {
        n: known?.n ?? k + 1, name: known?.name ?? 'Curva ' + (known?.n ?? k + 1), apexDist: apex * TRACE_STEP, gear: a.gear,
        minSpeed: Math.round(a.min), refMinSpeed: b ? Math.round(b.min) : null,
        brakeDist: a.brakeDist, refBrakeDist: b ? b.brakeDist : null,
        deltaMs: b && a.seg !== null && b.seg !== null ? a.seg - b.seg : null,
        balance,
      };
    });
    return this.corners;
  }

  heavy(): HeavyData {
    return {
      version: this.heavyVersion,
      map: this.trackMap(),
      current: downsample(this.current, 2),
      reference: downsample(this.reference(), 2),
      previous: downsample(this.previous, 2),
      corners: this.cornerAnalysis(),
      wearHistory: this.wearHistory,
      gapHistory: this.gapHistory,
    };
  }
}

/** Curvas: mínimos locais de velocidade com uma travagem ou queda clara antes. */
export function detectCorners(tr: Trace): number[] {
  const v = tr.speed;
  const n = v.length;
  const win = Math.round(120 / TRACE_STEP);
  const out: number[] = [];
  for (let i = win; i < n - win; i++) {
    const c = v[i];
    if (c === null) continue;
    let isMin = true;
    let maxBefore = c;
    for (let k = i - win; k <= i + win; k++) {
      const x = v[k];
      if (x === null) continue;
      if (x < c) { isMin = false; break; }
    }
    if (!isMin) continue;
    for (let k = Math.max(0, i - Math.round(500 / TRACE_STEP)); k < i; k++) { const x = v[k]; if (x !== null && x > maxBefore) maxBefore = x; }
    if (maxBefore - c < 25) continue;
    if (out.length && (i - out[out.length - 1]) * TRACE_STEP < 150) continue;
    out.push(i);
  }
  return out;
}

export function flagMessage(f: FlagState, sector: number | null): string {
  switch (f) {
    case 'yellow': return sector ? `Bandeira amarela no setor ${sector} · proibido ultrapassar` : 'Bandeira amarela · proibido ultrapassar';
    case 'sc': return 'Safety Car · mantém o delta positivo';
    case 'vsc': return 'Virtual Safety Car · respeita o delta mínimo';
    case 'red': return 'Sessão interrompida · regressa às boxes';
    case 'blue': return 'Bandeira azul · deixa passar o carro mais rápido';
    case 'chequered': return 'Bandeira de xadrez · fim da sessão';
    default: return 'Pista livre';
  }
}
