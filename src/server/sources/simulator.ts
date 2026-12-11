// Simulador: gera pacotes UDP 2025 reais (os mesmos bytes que o jogo envia) para uma
// sessão em Spa com 20 carros. Serve para ver a app sem o jogo e para testar o descodificador.
import { PacketId, encodePacket, MAX_CARS } from '../udp/packets';
import type { FlagState } from '../../shared/types';
import type { SessionKind } from '../../shared/f1';

// Traçado aproximado de Spa (coordenadas do design), escalado para 7004 m.
const SHAPE: [number, number][] = [[165,230],[180,150],[190,95],[196,70],[210,55],[228,62],[236,82],[262,140],[300,210],[322,252],[340,268],[362,262],[385,248],[480,210],[600,165],[720,122],[760,108],[782,122],[786,145],[808,160],[838,190],[852,228],[842,262],[812,292],[790,316],[800,338],[832,348],[872,370],[900,410],[898,452],[872,478],[820,486],[770,478],[735,490],[700,512],[650,520],[560,512],[470,490],[380,455],[290,410],[220,370],[175,340],[160,318],[178,300],[160,282],[158,258]];
const LENGTH = 7004;
const CORNERS: [number, number][] = [[.02,92],[.1,270],[.17,305],[.29,128],[.35,112],[.42,78],[.51,172],[.59,148],[.66,238],[.8,292],[.93,72]];
const S2 = 0.294, S3 = 0.732;

const DRIVERS: [string, number, number][] = [
  // nome, equipa, número
  ['Max Verstappen', 2, 1], ['Lando Norris', 8, 4], ['Duarte', 104, 17], ['Charles Leclerc', 1, 16], ['Oscar Piastri', 8, 81],
  ['Lewis Hamilton', 1, 44], ['George Russell', 0, 63], ['Andrea Kimi Antonelli', 0, 12], ['Fernando Alonso', 4, 14], ['Carlos Sainz', 3, 55],
  ['Pierre Gasly', 5, 10], ['Alexander Albon', 3, 23], ['Yuki Tsunoda', 2, 22], ['Lance Stroll', 4, 18], ['Nico Hulkenberg', 9, 27],
  ['Esteban Ocon', 7, 31], ['Liam Lawson', 6, 30], ['Oliver Bearman', 7, 87], ['Isack Hadjar', 6, 6], ['Gabriel Bortoleto', 9, 5],
];
const PLAYER = 2;

const geo = (() => {
  const L = [0];
  for (let i = 0; i < SHAPE.length; i++) {
    const a = SHAPE[i], b = SHAPE[(i + 1) % SHAPE.length];
    L.push(L[i] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = L[L.length - 1];
  return { L, total, scale: LENGTH / total };
})();

function at(frac: number): [number, number] {
  const s = (((frac % 1) + 1) % 1) * geo.total;
  let i = 0;
  while (geo.L[i + 1] < s) i++;
  const a = SHAPE[i], b = SHAPE[(i + 1) % SHAPE.length];
  const f = (s - geo.L[i]) / (geo.L[i + 1] - geo.L[i]);
  return [(a[0] + (b[0] - a[0]) * f - 500) * geo.scale, (a[1] + (b[1] - a[1]) * f - 290) * geo.scale];
}

/** Perfil de velocidade (km/h) ao longo da volta. */
function speedAt(p: number): number {
  let v = 336;
  for (const [c, min] of CORNERS) {
    let d = p - c;
    d -= Math.round(d);
    v = Math.min(v, min + (d < 0 ? 5500 : 2200) * Math.abs(d));
  }
  return v;
}

const GEARS = [0, 80, 120, 155, 190, 228, 265, 300];
const gearFor = (v: number) => { let g = 1; for (let i = 1; i < GEARS.length; i++) if (v > GEARS[i]) g = i + 1; return g; };
const rand = (seed: number) => { const x = Math.sin(seed * 12.9898) * 43758.5453; return x - Math.floor(x); };

interface SimCar {
  dist: number; // distância total percorrida (m)
  pace: number; // fator de ritmo (1 = referência)
  lap: number;
  lapStartT: number;
  laps: { time: number; s1: number; s2: number; s3: number; valid: boolean }[];
  s1: number; s2: number; sector: number;
  compound: number; actual: number; age: number;
  wear: [number, number, number, number];
  fuel: number;
  ers: number;
  pitUntil: number;
  pitLap: number;
  pits: number;
  stints: { endLap: number; actual: number; visual: number }[];
  speed: number; prevSpeed: number;
  invalid: boolean;
}

export interface SimOptions { kind: SessionKind; startLap?: number }

export class Simulator {
  private timer: NodeJS.Timeout | null = null;
  private cars: SimCar[] = [];
  private t = 0;
  private frame = 0;
  private uid = 0n;
  private kind: SessionKind = 'corrida';
  private flag: FlagState = 'green';
  private flagSince = 0;
  private totalLaps = 44;
  private historyIdx = 0;
  private emit: (b: Buffer) => void = () => {};

  start(emit: (b: Buffer) => void, opts: SimOptions = { kind: 'corrida' }): void {
    this.stop();
    this.emit = emit;
    this.kind = opts.kind;
    this.totalLaps = opts.kind === 'corrida' ? 44 : 0;
    this.uid = BigInt(Date.now()) * 1000n + BigInt(Math.floor(Math.random() * 1000));
    this.t = 0;
    this.frame = 0;
    this.flag = 'green';
    this.cars = DRIVERS.map((d, i) => {
      const pace = i === PLAYER ? 1 : 1.006 - i * 0.0011 + (rand(i) - 0.5) * 0.002;
      const fuel = opts.kind === 'corrida' ? 1.52 * 44 + 3 : opts.kind === 'quali' ? 8 : 40;
      const compound = opts.kind === 'quali' ? 16 : i % 4 === 3 ? 18 : 17;
      return {
        dist: -i * 18, pace, lap: 1, lapStartT: 0, laps: [], s1: 0, s2: 0, sector: 0,
        compound, actual: compound === 16 ? 19 : compound === 17 ? 18 : 17, age: opts.kind === 'quali' ? 0 : 2,
        wear: [0, 0, 0, 0], fuel, ers: 4e6 * 0.9, pitUntil: 0,
        pitLap: opts.kind === 'corrida' ? 14 + Math.floor(rand(i + 7) * 14) : 999, pits: 0, stints: [],
        speed: 0, prevSpeed: 0, invalid: false,
      };
    });
    this.emitEvent('SSTA');
    this.sendSlow(true);
    // avança algumas voltas para a app ter histórico, referência e mapa
    const warm = (opts.startLap ?? 6) - 1;
    const dt = 0.05;
    while (this.cars[PLAYER].lap <= warm) this.step(dt, true);
    this.timer = setInterval(() => this.step(1 / 30, false), 1000 / 30);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  get running(): boolean { return this.timer !== null; }

  setFlag(f: FlagState): void {
    const before = this.flag;
    this.flag = f;
    this.flagSince = this.t;
    if (f === 'red') this.emitEvent('RDFL');
    if (before === 'red' && f !== 'red') this.emitEvent('LGOT');
    if (f === 'chequered') this.emitEvent('CHQF');
  }

  private header(extra: Record<string, unknown> = {}) {
    return { sessionUID: this.uid, sessionTime: this.t, frameIdentifier: this.frame, overallFrameIdentifier: this.frame, playerCarIndex: PLAYER, ...extra };
  }

  private emitEvent(code: string, details?: Buffer): void {
    this.emit(encodePacket(PacketId.Event, this.header(), { code, details: details ?? Buffer.alloc(12) }));
  }

  private step(dt: number, fast: boolean): void {
    this.t += dt;
    this.frame++;
    const slow = this.flag === 'sc' || this.flag === 'vsc' || this.flag === 'red';
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      const lapDist = ((c.dist % LENGTH) + LENGTH) % LENGTH;
      const p = lapDist / LENGTH;
      // variação de volta para volta: o delta mexe-se de forma credível
      const wobble = i === PLAYER ? 1 + 0.004 * Math.sin(p * 9.2 + c.lap * 1.7) * p + 0.0015 * Math.sin(c.lap * 2.3) : 1;
      const wearLoss = 1 - (c.wear[2] + c.wear[3]) * 0.00006;
      let v = (speedAt(p) + (350 - speedAt(p)) * 0.22) * c.pace * wobble * wearLoss;
      if (slow) v = Math.min(v, this.flag === 'red' ? 80 : this.flag === 'sc' ? 160 : 190);
      const inPit = this.t < c.pitUntil;
      if (inPit) v = 80;
      if (c.dist < 0) v = Math.max(v, 60);
      c.prevSpeed = c.speed;
      c.speed = v;
      const before = c.dist;
      c.dist += (v / 3.6) * dt;
      // instante exato em que a distância d foi cruzada neste passo
      const crossAt = (d: number) => (this.t - dt + (dt * (d - before)) / Math.max(1e-6, c.dist - before) - c.lapStartT) * 1000;
      // setores
      if (before >= 0) {
        const base = Math.floor(before / LENGTH) * LENGTH;
        if (before < base + LENGTH * S2 && c.dist >= base + LENGTH * S2) { c.s1 = crossAt(base + LENGTH * S2); c.sector = 1; }
        if (before < base + LENGTH * S3 && c.dist >= base + LENGTH * S3) { c.s2 = crossAt(base + LENGTH * S3) - c.s1; c.sector = 2; }
      }
      // volta completa
      if (Math.floor(c.dist / LENGTH) + 1 > c.lap && c.dist > 0) {
        const line = Math.floor(c.dist / LENGTH) * LENGTH;
        const time = crossAt(line);
        const startT = this.t - dt + (dt * (line - before)) / Math.max(1e-6, c.dist - before);
        c.laps.push({ time, s1: c.s1, s2: c.s2, s3: time - c.s1 - c.s2, valid: !c.invalid && c.lap > 0 });
        c.lap++;
        c.lapStartT = startT;
        c.sector = 0;
        c.invalid = i === PLAYER && rand(c.lap * 3.1) < 0.08;
        c.age++;
        const base = c.compound === 16 ? 3.4 : c.compound === 17 ? 2.6 : 1.9;
        c.wear = c.wear.map((w, k) => w + base * [0.88, 1.12, 1.0, 1.25][k] * (1 + 0.02 * c.age)) as SimCar['wear'];
        c.fuel = Math.max(0.5, c.fuel - 1.52);
        if (c.lap === c.pitLap && this.kind === 'corrida') {
          c.pitUntil = this.t + 21;
          c.stints.push({ endLap: c.lap - 1, actual: c.actual, visual: c.compound });
          c.compound = c.compound === 18 ? 17 : 18;
          c.actual = c.compound === 18 ? 17 : 18;
          c.age = 0;
          c.wear = [0, 0, 0, 0];
          c.pits++;
        }
        if (i === PLAYER && !fast) {
          const best = Math.min(...this.cars.map((x) => Math.min(...x.laps.map((l) => (l.valid ? l.time : Infinity)))));
          if (time <= best) {
            const d = Buffer.alloc(12); d[0] = i; d.writeFloatLE(time / 1000, 1);
            this.emitEvent('FTLP', d);
          }
        }
      }
      // ERS: carrega nas travagens, gasta nas retas
      const accel = (c.speed - c.prevSpeed) / Math.max(dt, 1e-3);
      c.ers = Math.max(0, Math.min(4e6, c.ers + (accel < -20 ? 160000 : v > 250 ? -95000 : 15000) * dt));
    }
    if (this.flag === 'red' && this.t - this.flagSince > 1e9) this.flag = 'green';
    const every = fast ? 1 : 1;
    if (this.frame % every === 0) this.sendFast();
    if (this.frame % (fast ? 5 : 15) === 0) this.sendSlow(false);
    if (fast && this.frame % 2 === 0) this.sendHistory();
    if (!fast) this.sendHistory();
  }

  private order(): number[] {
    return this.cars.map((c, i) => [i, c.dist] as const).sort((a, b) => b[1] - a[1]).map((x) => x[0]);
  }

  private sendFast(): void {
    const order = this.order();
    const posOf = new Map(order.map((idx, k) => [idx, k + 1]));
    const leader = this.cars[order[0]];
    const lapData = this.cars.map((c, i) => {
      const pos = posOf.get(i)!;
      const ahead = pos > 1 ? this.cars[order[pos - 2]] : null;
      const gapMs = (d: number) => Math.max(0, Math.round((d / 70) * 1000));
      const toFront = ahead ? gapMs(ahead.dist - c.dist) : 0;
      const toLeader = gapMs(leader.dist - c.dist);
      const lapDist = c.dist < 0 ? c.dist : c.dist % LENGTH;
      return {
        lastLapTimeInMS: Math.round(c.laps[c.laps.length - 1]?.time ?? 0),
        currentLapTimeInMS: Math.round((this.t - c.lapStartT) * 1000),
        sector1TimeMSPart: Math.round(c.s1) % 60000, sector1TimeMinutesPart: Math.floor(c.s1 / 60000),
        sector2TimeMSPart: Math.round(c.s2) % 60000, sector2TimeMinutesPart: Math.floor(c.s2 / 60000),
        deltaToCarInFrontMSPart: toFront % 60000, deltaToCarInFrontMinutesPart: Math.floor(toFront / 60000),
        deltaToRaceLeaderMSPart: toLeader % 60000, deltaToRaceLeaderMinutesPart: Math.floor(toLeader / 60000),
        lapDistance: lapDist, totalDistance: c.dist, safetyCarDelta: this.flag === 'sc' || this.flag === 'vsc' ? 1.2 : 0,
        carPosition: pos, currentLapNum: c.lap, pitStatus: this.t < c.pitUntil ? 1 : 0, numPitStops: c.pits,
        sector: c.sector, currentLapInvalid: c.invalid ? 1 : 0, penalties: 0, totalWarnings: 0, cornerCuttingWarnings: 0,
        gridPosition: i + 1, driverStatus: this.t < c.pitUntil ? 2 : 4, resultStatus: 2, pitLaneTimerActive: this.t < c.pitUntil ? 1 : 0,
      };
    });
    const h = this.header();
    this.emit(encodePacket(PacketId.LapData, h, { lapData, timeTrialPBCarIdx: 255, timeTrialRivalCarIdx: 255 }));

    const motion = this.cars.map((c) => {
      const p = (((c.dist % LENGTH) + LENGTH) % LENGTH) / LENGTH;
      const [x, z] = at(p);
      const [x2, z2] = at(p + 0.002);
      const [x0, z0] = at(p - 0.002);
      const yaw = Math.atan2(x2 - x, z2 - z);
      const h1 = Math.atan2(x - x0, z - z0);
      let dYaw = yaw - h1; dYaw = Math.atan2(Math.sin(dYaw), Math.cos(dYaw));
      const vms = c.speed / 3.6;
      const lat = Math.max(-5.5, Math.min(5.5, (vms * vms * dYaw) / (0.004 * LENGTH) / 9.81));
      const lon = Math.max(-5, Math.min(2, (c.speed - c.prevSpeed) / 3.6 / (1 / 30) / 9.81));
      return { worldPositionX: x, worldPositionY: 0, worldPositionZ: z, worldVelocityX: 0, worldVelocityY: 0, worldVelocityZ: 0, gForceLateral: lat, gForceLongitudinal: lon, gForceVertical: 1 + Math.abs(lat) * 0.1, yaw, pitch: 0, roll: 0 };
    });
    this.emit(encodePacket(PacketId.Motion, h, { carMotionData: motion }));

    const tele = this.cars.map((c, i) => {
      const v = c.speed;
      const dv = c.speed - c.prevSpeed;
      const g = gearFor(v);
      const lo = GEARS[g - 1], hi = GEARS[g] ?? 345;
      const f = Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
      const braking = dv < -0.4;
      const p = (((c.dist % LENGTH) + LENGTH) % LENGTH) / LENGTH;
      const osc = (k: number) => 4 * Math.sin(this.t * 0.9 + k * 1.7 + i);
      const base = c.compound === 16 ? [94, 100, 90, 96] : [92, 98, 88, 94];
      const surf = [base[2] + osc(2) + (v < 200 && dv > 0 ? 6 : 0), base[3] + osc(3) + (v < 200 && dv > 0 ? 7 : 0), base[0] + osc(0) + (braking ? 8 : 0), base[1] + osc(1) + (braking ? 9 : 0)];
      const brakeT = [480, 500, 620, 650].map((b) => b + (braking ? 250 : 0) + 80 * Math.sin(this.t + b));
      return {
        speed: Math.round(v), throttle: braking ? 0 : v > 330 ? 1 : dv > 0 ? Math.min(1, 0.4 + dv * 0.3) : 0.3,
        steer: Math.max(-1, Math.min(1, Math.sin(p * 40) * (v < 200 ? 0.5 : 0.1))), brake: braking ? Math.min(1, -dv * 0.25) : 0,
        clutch: 0, gear: g, engineRPM: Math.round(10600 + 1700 * f), drs: v > 285 && p > 0.12 && p < 0.27 && this.flag === 'green' ? 1 : 0,
        revLightsPercent: Math.round(f * 100), revLightsBitValue: (1 << Math.round(f * 15)) - 1,
        brakesTemperature: brakeT, tyresSurfaceTemperature: surf.map(Math.round), tyresInnerTemperature: surf.map((s) => Math.round(s + 5)),
        engineTemperature: 105, tyresPressure: [21.4, 21.6, 23.2, 23.5].map((x, k) => x + (surf[k] - 90) * 0.02), surfaceType: [0, 0, 0, 0],
      };
    });
    this.emit(encodePacket(PacketId.CarTelemetry, h, { carTelemetryData: tele, mfdPanelIndex: 255, mfdPanelIndexSecondaryPlayer: 255, suggestedGear: 0 }));

    const lapsLeft = (c: SimCar) => this.totalLaps ? this.totalLaps - c.lap + 1 : 10;
    const status = this.cars.map((c, i) => ({
      tractionControl: 0, antiLockBrakes: 0, fuelMix: 1, frontBrakeBias: 56, pitLimiterStatus: this.t < c.pitUntil ? 1 : 0,
      fuelInTank: c.fuel - 1.52 * ((((c.dist % LENGTH) + LENGTH) % LENGTH) / LENGTH), fuelCapacity: 110,
      fuelRemainingLaps: c.fuel / 1.52 - lapsLeft(c), maxRPM: 13000, idleRPM: 4000, maxGears: 8,
      drsAllowed: this.flag === 'green' ? 1 : 0, drsActivationDistance: 0, actualTyreCompound: c.actual, visualTyreCompound: c.compound,
      tyresAgeLaps: c.age, vehicleFiaFlags: this.flag === 'yellow' ? 3 : this.flag === 'blue' && i === PLAYER ? 2 : 1,
      enginePowerICE: 560000, enginePowerMGUK: 120000, ersStoreEnergy: c.ers, ersDeployMode: 1,
      ersHarvestedThisLapMGUK: 820000, ersHarvestedThisLapMGUH: 410000, ersDeployedThisLap: Math.min(4e6, (this.t - c.lapStartT) * 22000), networkPaused: 0,
    }));
    this.emit(encodePacket(PacketId.CarStatus, h, { carStatusData: status }));

    const me = this.cars[PLAYER];
    const pm = (((me.dist % LENGTH) + LENGTH) % LENGTH) / LENGTH;
    const lat = motion[PLAYER].gForceLateral;
    const slowCorner = me.speed < 160 ? 1 : 0.4;
    this.emit(encodePacket(PacketId.MotionEx, h, {
      suspensionPosition: [4, 4, 3, 3], suspensionVelocity: [0, 0, 0, 0], suspensionAcceleration: [0, 0, 0, 0],
      wheelSpeed: [me.speed / 3.6, me.speed / 3.6, me.speed / 3.6, me.speed / 3.6],
      wheelSlipRatio: [0.02 * (me.speed < 150 ? 2 : 1), 0.02, 0.01, 0.01],
      wheelSlipAngle: [0.03 * Math.abs(lat) * 0.2, 0.03 * Math.abs(lat) * 0.2, 0.05 * Math.abs(lat) * 0.2 * slowCorner + 0.01 * Math.sin(pm * 30), 0.05 * Math.abs(lat) * 0.2 * slowCorner],
      wheelLatForce: [0, 0, 0, 0], wheelLongForce: [0, 0, 0, 0], heightOfCOGAboveGround: 0.25,
      localVelocityX: 0, localVelocityY: 0, localVelocityZ: me.speed / 3.6, angularVelocityX: 0, angularVelocityY: 0, angularVelocityZ: 0,
      angularAccelerationX: 0, angularAccelerationY: 0, angularAccelerationZ: 0, frontWheelsAngle: 0,
      wheelVertForce: [3200, 3300, 2900, 3000].map((f) => f + me.speed * 8), frontAeroHeight: 0.03 - me.speed * 0.00004, rearAeroHeight: 0.07 - me.speed * 0.00006,
      frontRollAngle: lat * 0.003, rearRollAngle: lat * 0.0025, chassisYaw: 0, chassisPitch: 0, wheelCamber: [-1.5, -1.5, -3, -3], wheelCamberGain: [0, 0, 0, 0],
    }));
  }

  private sendSlow(initial: boolean): void {
    const h = this.header();
    const sessionType = this.kind === 'corrida' ? 15 : this.kind === 'quali' ? 7 : 2;
    const duration = this.kind === 'corrida' ? 7200 : this.kind === 'quali' ? 720 : 3600;
    const left = Math.max(0, duration - Math.floor(this.t));
    const zones = Array.from({ length: 21 }, (_, k) => ({ zoneStart: k / 21, zoneFlag: this.flag === 'yellow' && k >= 9 && k <= 11 ? 3 : 0 }));
    const forecast = [0, 5, 10, 15, 30, 60].map((m) => ({ sessionType, timeOffset: m, weather: m >= 10 && m <= 15 ? 3 : 2, trackTemperature: 29, trackTemperatureChange: 2, airTemperature: 21, airTemperatureChange: 2, rainPercentage: m === 0 ? 10 : m === 5 ? 20 : m === 10 ? 45 : m === 15 ? 60 : m === 30 ? 30 : 15 }));
    this.emit(encodePacket(PacketId.Session, h, {
      weather: 2, trackTemperature: 29, airTemperature: 21, totalLaps: this.totalLaps, trackLength: LENGTH, sessionType, trackId: 10,
      formula: 0, sessionTimeLeft: left, sessionDuration: duration, pitSpeedLimit: 80, gamePaused: 0, numMarshalZones: 21,
      marshalZones: zones, safetyCarStatus: this.flag === 'sc' ? 1 : this.flag === 'vsc' ? 2 : 0, numWeatherForecastSamples: forecast.length,
      weatherForecastSamples: forecast, forecastAccuracy: 0, pitStopWindowIdealLap: this.kind === 'corrida' ? 26 : 0,
      pitStopWindowLatestLap: this.kind === 'corrida' ? 29 : 0, pitStopRejoinPosition: this.kind === 'corrida' ? 6 : 0,
      sector2LapDistanceStart: LENGTH * S2, sector3LapDistanceStart: LENGTH * S3,
    }));
    const dmg = this.cars.map((c) => ({ tyresWear: c.wear, tyresDamage: c.wear.map((w) => Math.round(w)), brakesDamage: [0, 0, 0, 0], tyreBlisters: [0, 0, 0, 0], frontLeftWingDamage: c === this.cars[PLAYER] ? 12 : 0, frontRightWingDamage: c === this.cars[PLAYER] ? 4 : 0, floorDamage: c === this.cars[PLAYER] ? 8 : 0, diffuserDamage: 2, gearBoxDamage: 9, engineDamage: 3, engineICEWear: 18, engineMGUHWear: 22, engineMGUKWear: 15, engineESWear: 12, engineCEWear: 10, engineTCWear: 20 }));
    this.emit(encodePacket(PacketId.CarDamage, h, { carDamageData: dmg }));
    if (initial || this.frame % 150 === 0) {
      const parts = DRIVERS.map(([name, teamId, num]) => ({ aiControlled: name === 'Duarte' ? 0 : 1, teamId, raceNumber: num, name, numColours: 1, liveryColours: [{ red: 225, green: 6, blue: 0 }] }));
      this.emit(encodePacket(PacketId.Participants, h, { numActiveCars: DRIVERS.length, participants: parts }));
      const setup = { frontWing: 18, rearWing: 14, onThrottle: 55, offThrottle: 50, frontCamber: -3.2, rearCamber: -1.8, frontToe: 0.05, rearToe: 0.2, frontSuspension: 22, rearSuspension: 8, frontAntiRollBar: 14, rearAntiRollBar: 6, frontSuspensionHeight: 22, rearSuspensionHeight: 50, brakePressure: 100, brakeBias: 56, engineBraking: 50, rearLeftTyrePressure: 21.5, rearRightTyrePressure: 21.5, frontLeftTyrePressure: 23.5, frontRightTyrePressure: 23.5, ballast: 6, fuelLoad: 70 };
      this.emit(encodePacket(PacketId.CarSetups, h, { carSetups: Array(MAX_CARS).fill(setup), nextFrontWingValue: 18 }));
      const me = this.cars[PLAYER];
      const sets = [16, 16, 16, 17, 17, 17, 18, 18, 7, 7, 7, 8, 8].map((v, k) => ({ actualTyreCompound: v === 16 ? 19 : v === 17 ? 18 : v === 18 ? 17 : v, visualTyreCompound: v, wear: k === 3 ? Math.round(me.wear[3]) : k === 0 ? 12 : 0, available: 1, recommendedSession: 0, lifeSpan: 20, usableLife: v === 16 ? 14 : v === 17 ? 24 : 34, lapDeltaTime: v === 16 ? 0 : v === 17 ? 450 : 900, fitted: k === 3 ? 1 : 0 }));
      this.emit(encodePacket(PacketId.TyreSets, h, { carIdx: PLAYER, tyreSetData: sets, fittedIdx: 3 }));
    }
  }

  private sendHistory(): void {
    const i = this.historyIdx++ % this.cars.length;
    const idx = this.historyIdx % 3 === 0 ? PLAYER : i;
    const c = this.cars[idx];
    const laps = c.laps.slice(0, 100);
    const best = (sel: (l: SimCar['laps'][number]) => number) => {
      let bi = 0, bv = Infinity;
      laps.forEach((l, k) => { if (l.valid && sel(l) < bv) { bv = sel(l); bi = k + 1; } });
      return bi;
    };
    const split = (ms: number) => ({ ms: Math.round(ms) % 60000, min: Math.floor(ms / 60000) });
    const hist = laps.map((l) => {
      const a = split(l.s1), b = split(l.s2), d = split(l.s3);
      return { lapTimeInMS: Math.round(l.time), sector1TimeMSPart: a.ms, sector1TimeMinutesPart: a.min, sector2TimeMSPart: b.ms, sector2TimeMinutesPart: b.min, sector3TimeMSPart: d.ms, sector3TimeMinutesPart: d.min, lapValidBitFlags: l.valid ? 0x0f : 0 };
    });
    hist.push({ lapTimeInMS: 0, sector1TimeMSPart: 0, sector1TimeMinutesPart: 0, sector2TimeMSPart: 0, sector2TimeMinutesPart: 0, sector3TimeMSPart: 0, sector3TimeMinutesPart: 0, lapValidBitFlags: 0x0f });
    const stints = [...c.stints, { endLap: 255, actual: c.actual, visual: c.compound }].map((s) => ({ endLap: s.endLap, tyreActualCompound: s.actual, tyreVisualCompound: s.visual }));
    this.emit(encodePacket(PacketId.SessionHistory, this.header(), {
      carIdx: idx, numLaps: hist.length, numTyreStints: stints.length,
      bestLapTimeLapNum: best((l) => l.time), bestSector1LapNum: best((l) => l.s1), bestSector2LapNum: best((l) => l.s2), bestSector3LapNum: best((l) => l.s3),
      lapHistoryData: hist, tyreStintsHistoryData: stints,
    }));
  }
}
