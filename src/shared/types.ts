// Contrato entre o serviço de telemetria e a interface.
// Ordem das rodas na interface: [DE, DD, TE, TD] = [diant. esq., diant. dir., tras. esq., tras. dir.].
import type { SessionKind } from './f1';

export type Wheels = [number, number, number, number];
export type FlagState = 'green' | 'yellow' | 'sc' | 'vsc' | 'red' | 'blue' | 'chequered';
export type SourceKind = 'live' | 'sim' | 'replay';

export interface LinkStatus {
  source: SourceKind;
  receiving: boolean;
  hz: number;
  lastPacketAgoMs: number | null;
  wrongFormat: number | null; // formato recebido quando não é 2025
  port: number;
  recording: string | null;
  replay?: { file: string; progress: number; paused: boolean; speed: number } | null;
}

export interface ForecastPoint { offsetMin: number; weather: number; rain: number; trackTemp: number; airTemp: number }

export interface SessionInfo {
  uid: string;
  type: number;
  kind: SessionKind;
  name: string;
  trackId: number;
  trackName: string;
  trackShort: string;
  trackLength: number;
  totalLaps: number;
  timeLeft: number;
  duration: number;
  weather: number;
  trackTemp: number;
  airTemp: number;
  forecast: ForecastPoint[];
  safetyCar: number;
  flag: FlagState;
  flagSector: number | null; // setor (1–3) com amarela
  flagMessage: string;
  yellowZones: { start: number; end: number }[]; // frações da volta
  pitWindow: { ideal: number; latest: number; rejoin: number } | null;
  paused: boolean;
  sector2Start: number;
  sector3Start: number;
  pitSpeedLimit: number;
  formula: number;
}

export interface CarRow {
  idx: number;
  pos: number;
  code: string;
  name: string;
  team: string;
  color: string;
  number: number;
  isPlayer: boolean;
  lap: number;
  gapLeaderMs: number | null;
  intervalMs: number | null;
  bestLapMs: number | null;
  lastLapMs: number | null;
  compound: number;
  tyreAge: number;
  pit: 'PIT' | 'BOX' | null;
  drs: boolean;
  status: 'run' | 'in' | 'out' | 'garage' | 'dnf' | 'dsq' | 'fin' | 'nc' | 'ret';
  points?: number;
  lapFraction: number; // 0..1 posição na volta
  x: number;
  z: number;
  penaltiesSec: number;
  numPitStops: number;
}

export interface CarLive {
  speed: number; throttle: number; brake: number; steer: number; clutch: number; gear: number;
  rpm: number; maxRpm: number; revPct: number; revBits: number; drs: boolean; drsAllowed: boolean; drsDistance: number;
  suggestedGear: number;
  ersPct: number; ersStoreJ: number; ersMode: number; ersDeployedLapJ: number; ersHarvestKJ: number; ersHarvestHJ: number;
  powerIce: number; powerMguk: number;
  fuelKg: number; fuelCapacity: number; fuelLapsMargin: number; fuelMix: number; fuelPerLap: number | null; fuelTargetPerLap: number | null;
  brakeBias: number; tc: number; abs: number; pitLimiter: boolean; engineTemp: number;
  compoundActual: number; compoundVisual: number; tyreAge: number;
  tyreSurface: Wheels; tyreInner: Wheels; tyrePressure: Wheels; brakeTemp: Wheels;
  tyreWear: Wheels; tyreDamage: Wheels; brakeDamage: Wheels; tyreBlisters: Wheels;
  damage: { fwl: number; fwr: number; rw: number; floor: number; diffuser: number; sidepod: number; gearbox: number; engine: number; drsFault: boolean; ersFault: boolean };
  pu: { ice: number; mguh: number; mguk: number; es: number; ce: number; tc: number; blown: boolean; seized: boolean };
  g: { lat: number; lon: number; vert: number };
  slipRatio: Wheels; slipAngle: Wheels; wheelLoad: Wheels; suspension: Wheels;
  aero: { frontHeight: number; rearHeight: number; frontRoll: number; rearRoll: number; pitch: number };
  x: number; z: number; yaw: number;
}

export interface LapRecord {
  n: number; timeMs: number; s1: number; s2: number; s3: number; valid: boolean;
  compound?: number; fuelUsed?: number | null; wear?: Wheels | null; gapAhead?: number | null; gapBehind?: number | null;
  ersUsedMJ?: number | null; ersHarvestMJ?: number | null; pit?: boolean;
}

export interface LapState {
  num: number; currentMs: number; lastMs: number | null; bestMs: number | null; bestLapNum: number | null;
  sector: number; sectorMs: [number | null, number | null, number | null];
  bestSectors: [number | null, number | null, number | null];
  sessionBestSectors: [number | null, number | null, number | null];
  sessionBestLapMs: number | null;
  invalid: boolean; lapDistance: number; lapFraction: number;
  deltaMs: number | null; predictedMs: number | null; refLap: number | null; refLapMs: number | null; refLabel: string;
  position: number; carsOnTrack: number; gridPosition: number;
  gapAheadMs: number | null; gapBehindMs: number | null; codeAhead: string | null; codeBehind: string | null;
  colorAhead: string | null; colorBehind: string | null;
  pitStops: number; penaltiesSec: number; warnings: number; cornerWarnings: number;
  pitStatus: number; driverStatus: number;
  previousMini: LapState['miniSectors'];
  previousLap: number;
  miniSectors: ('invalid' | 'baseline' | 'purple' | 'green' | 'yellow' | 'current' | null)[];
}

export interface StintInfo { n: number; startLap: number; endLap: number | null; compound: number; actual: number }

export interface TyreSetInfo { idx: number; actual: number; visual: number; wear: number; available: boolean; fitted: boolean; lapDelta: number; usableLife: number; recommended: number }

export interface CarSetupInfo {
  frontWing: number; rearWing: number; onThrottle: number; offThrottle: number;
  frontCamber: number; rearCamber: number; frontToe: number; rearToe: number;
  frontSuspension: number; rearSuspension: number; frontAntiRollBar: number; rearAntiRollBar: number;
  frontRideHeight: number; rearRideHeight: number; brakePressure: number; brakeBias: number; engineBraking: number;
  tyrePressure: Wheels; ballast: number; fuelLoad: number;
}

export interface StrategyInfo {
  pitLossS: number;
  pitLossMeasured: boolean;
  rejoinPos: number | null;
  rejoinBehind: string | null;
  windowOpen: boolean;
  cheapStop: 'sc' | 'vsc' | 'red' | null;
  effectiveLossS: number;
  tyreLimitLap: number | null;
}

export interface RadioMessage {
  id: number; at: number; lap: number; sessionTime: string; text: string;
  kind: 'info' | 'warn' | 'alert' | 'answer' | 'driver';
  priority: number;
  suggestion?: string;
  speak?: boolean;
}

export interface Snapshot {
  steward: { at: number; decision: string; reason: string } | null;
  t: number;
  link: LinkStatus;
  session: SessionInfo | null;
  playerIdx: number;
  team: { name: string; color: string; number: number } | null;
  car: CarLive | null;
  lap: LapState | null;
  laps: LapRecord[];
  stints: StintInfo[];
  tower: CarRow[];
  tyreSets: TyreSetInfo[];
  setup: CarSetupInfo | null;
  strategy: StrategyInfo | null;
  radio: RadioMessage[];
}

/** Canais por distância (uma amostra a cada TRACE_STEP metros). */
export const TRACE_STEP = 5;
export interface Trace {
  lap: number;
  timeMs: number | null; // tempo final (null se em curso)
  valid: boolean;
  t: (number | null)[]; speed: (number | null)[]; throttle: (number | null)[]; brake: (number | null)[];
  gear: (number | null)[]; steer: (number | null)[]; ers: (number | null)[];
  tFL: (number | null)[]; tFR: (number | null)[]; tRL: (number | null)[]; tRR: (number | null)[];
  latG: (number | null)[]; lonG: (number | null)[];
  slipF: (number | null)[]; slipR: (number | null)[];
  iFL: (number | null)[]; iFR: (number | null)[]; iRL: (number | null)[]; iRR: (number | null)[];
  bFL: (number | null)[]; bFR: (number | null)[]; bRL: (number | null)[]; bRR: (number | null)[];
  hF: (number | null)[]; hR: (number | null)[];
}

export interface TrackCorner { n: number; /** Posição na volta (0..1). */ f: number; name?: string }

export interface TrackMap {
  /** Muda só quando o traçado muda. */
  key: string;
  trackId: number;
  corners: TrackCorner[];
  length: number;
  /** Pontos do traçado (x, z) em metros, um por amostra da distância. */
  points: [number, number][];
  complete: boolean;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
}

export interface CornerInfo {
  n: number; name: string; apexDist: number; gear: number;
  minSpeed: number; refMinSpeed: number | null;
  brakeDist: number | null; refBrakeDist: number | null;
  deltaMs: number | null;
  balance: 'sub' | 'sobre' | 'neutro';
}

export interface HeavyData {
  version: number;
  map: TrackMap | null;
  current: Trace | null;
  reference: Trace | null;
  previous: Trace | null;
  corners: CornerInfo[];
  wearHistory: { lap: number; wear: Wheels }[];
  gapHistory: { lap: number; ahead: number | null; behind: number | null; codeAhead: string | null; codeBehind: string | null }[];
}

export type ServerMessage =
  | { type: 'snapshot'; data: Snapshot }
  | { type: 'heavy'; data: HeavyData }
  | { type: 'settings'; data: Settings };

export type ClientMessage =
  | { type: 'ask'; text: string }
  | { type: 'radio-ack'; id: number; accept: boolean }
  | { type: 'preview-penalty' }
  | { type: 'simulate-flag'; flag: FlagState }
  | { type: 'source'; source: SourceKind; file?: string }
  | { type: 'replay-control'; action: 'pause' | 'play' | 'seek' | 'speed'; value?: number };

// ---------- Definições ----------
export type WidgetType =
  | 'tower' | 'dash' | 'delta' | 'map' | 'laps' | 'tyres' | 'tyreWear' | 'tyreTemp' | 'energy' | 'fuel'
  | 'strategy' | 'radio' | 'session' | 'compare' | 'corners' | 'gaps' | 'pace' | 'weather' | 'damage'
  | 'brakeTemp' | 'aero' | 'ersLap' | 'gforce' | 'pu' | 'slip' | 'trace' | 'tyreSets';

export interface WidgetPlacement {
  id: string;
  type: WidgetType;
  x: number; y: number; w: number; h: number; // grelha 24 × 16
  options?: Record<string, string | boolean>;
}

export interface ProfileLayout {
  widgets: WidgetPlacement[];
  themeOnFlags: boolean;
  showFlagBar: boolean;
  voice: boolean;
  hideHeaders: boolean;
}

export interface Settings {
  udp: { ip: string; port: number; hz: 60 | 30 | 20 };
  source: SourceKind;
  autoProfile: boolean;
  units: { speed: 'kmh' | 'mph'; temp: 'c' | 'f'; pressure: 'psi' | 'bar'; fuel: 'kg' | 'laps' };
  deltaRef: 'best' | 'stint' | 'session' | 'previous' | 'alltime';
  appearance: { accent: 'team' | string; density: 'normal' | 'compact' | 'large'; fullscreen: boolean; animations: boolean; display: number; carImage: string };
  flags: { theme: boolean; intensity: 'frame' | 'bar' | 'full'; react: Record<'yellow' | 'sc' | 'vsc' | 'red' | 'blue' | 'rain', boolean>; sound: boolean };
  radio: { voice: string; language: 'pt' | 'en'; volume: number; silentOnHotlap: boolean; enabled: boolean };
  ai: { mode: 'local' | 'cloud'; verbosity: 'min' | 'normal' | 'detail'; shareSetup: boolean; setupProposals: boolean; apiKey: string; model: string };
  data: { saveTelemetry: boolean };
  layouts: Record<SessionKind, ProfileLayout>;
  pitLossS: number;
}

export const MINI_COUNT = 24;
export type ComparisonTrace = Pick<Trace, 'lap' | 'timeMs' | 'valid' | 'speed' | 'gear' | 't' | 'throttle' | 'brake'>;
export interface ReviewLap {
  trace: ComparisonTrace;
  mini: LapState['miniSectors'];
  times: (number | null)[];
  compound: number;
  age: number;
  sectors: number[];
  partial: boolean;
}
export interface Review {
  field: CarRow[];
  standings: Record<number, CarRow[]>;
  session: SessionInfo | null;
  map: TrackMap | null;
  laps: ReviewLap[];
}
