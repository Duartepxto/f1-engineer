// Esquemas dos pacotes UDP do F1 25 (formato 2025), segundo a especificação da EA.
// Ordem das rodas em todos os arrays de 4: [RL, RR, FL, FR] (traseira esq., traseira dir., dianteira esq., dianteira dir.).
import { read, sizeOf, encode, type Schema } from './codec';

export const PACKET_FORMAT = 2025;
export const MAX_CARS = 22;

export enum PacketId {
  Motion = 0, Session = 1, LapData = 2, Event = 3, Participants = 4, CarSetups = 5,
  CarTelemetry = 6, CarStatus = 7, FinalClassification = 8, LobbyInfo = 9, CarDamage = 10,
  SessionHistory = 11, TyreSets = 12, MotionEx = 13, TimeTrial = 14, LapPositions = 15,
}

export const Header: Schema = [
  ['packetFormat', 'u16'], ['gameYear', 'u8'], ['gameMajorVersion', 'u8'], ['gameMinorVersion', 'u8'],
  ['packetVersion', 'u8'], ['packetId', 'u8'], ['sessionUID', 'u64'], ['sessionTime', 'f32'],
  ['frameIdentifier', 'u32'], ['overallFrameIdentifier', 'u32'], ['playerCarIndex', 'u8'], ['secondaryPlayerCarIndex', 'u8'],
];

const CarMotion: Schema = [
  ['worldPositionX', 'f32'], ['worldPositionY', 'f32'], ['worldPositionZ', 'f32'],
  ['worldVelocityX', 'f32'], ['worldVelocityY', 'f32'], ['worldVelocityZ', 'f32'],
  ['worldForwardDirX', 'i16'], ['worldForwardDirY', 'i16'], ['worldForwardDirZ', 'i16'],
  ['worldRightDirX', 'i16'], ['worldRightDirY', 'i16'], ['worldRightDirZ', 'i16'],
  ['gForceLateral', 'f32'], ['gForceLongitudinal', 'f32'], ['gForceVertical', 'f32'],
  ['yaw', 'f32'], ['pitch', 'f32'], ['roll', 'f32'],
];

const MarshalZone: Schema = [['zoneStart', 'f32'], ['zoneFlag', 'i8']];
const WeatherForecast: Schema = [
  ['sessionType', 'u8'], ['timeOffset', 'u8'], ['weather', 'u8'], ['trackTemperature', 'i8'],
  ['trackTemperatureChange', 'i8'], ['airTemperature', 'i8'], ['airTemperatureChange', 'i8'], ['rainPercentage', 'u8'],
];

const SessionBody: Schema = [
  ['weather', 'u8'], ['trackTemperature', 'i8'], ['airTemperature', 'i8'], ['totalLaps', 'u8'],
  ['trackLength', 'u16'], ['sessionType', 'u8'], ['trackId', 'i8'], ['formula', 'u8'],
  ['sessionTimeLeft', 'u16'], ['sessionDuration', 'u16'], ['pitSpeedLimit', 'u8'], ['gamePaused', 'u8'],
  ['isSpectating', 'u8'], ['spectatorCarIndex', 'u8'], ['sliProNativeSupport', 'u8'], ['numMarshalZones', 'u8'],
  ['marshalZones', MarshalZone, 21], ['safetyCarStatus', 'u8'], ['networkGame', 'u8'],
  ['numWeatherForecastSamples', 'u8'], ['weatherForecastSamples', WeatherForecast, 64],
  ['forecastAccuracy', 'u8'], ['aiDifficulty', 'u8'], ['seasonLinkIdentifier', 'u32'],
  ['weekendLinkIdentifier', 'u32'], ['sessionLinkIdentifier', 'u32'], ['pitStopWindowIdealLap', 'u8'],
  ['pitStopWindowLatestLap', 'u8'], ['pitStopRejoinPosition', 'u8'], ['steeringAssist', 'u8'],
  ['brakingAssist', 'u8'], ['gearboxAssist', 'u8'], ['pitAssist', 'u8'], ['pitReleaseAssist', 'u8'],
  ['ERSAssist', 'u8'], ['DRSAssist', 'u8'], ['dynamicRacingLine', 'u8'], ['dynamicRacingLineType', 'u8'],
  ['gameMode', 'u8'], ['ruleSet', 'u8'], ['timeOfDay', 'u32'], ['sessionLength', 'u8'],
  ['speedUnitsLeadPlayer', 'u8'], ['temperatureUnitsLeadPlayer', 'u8'], ['speedUnitsSecondaryPlayer', 'u8'],
  ['temperatureUnitsSecondaryPlayer', 'u8'], ['numSafetyCarPeriods', 'u8'], ['numVirtualSafetyCarPeriods', 'u8'],
  ['numRedFlagPeriods', 'u8'], ['equalCarPerformance', 'u8'], ['recoveryMode', 'u8'], ['flashbackLimit', 'u8'],
  ['surfaceType', 'u8'], ['lowFuelMode', 'u8'], ['raceStarts', 'u8'], ['tyreTemperature', 'u8'],
  ['pitLaneTyreSim', 'u8'], ['carDamage', 'u8'], ['carDamageRate', 'u8'], ['collisions', 'u8'],
  ['collisionsOffForFirstLapOnly', 'u8'], ['mpUnsafePitRelease', 'u8'], ['mpOffForGriefing', 'u8'],
  ['cornerCuttingStringency', 'u8'], ['parcFermeRules', 'u8'], ['pitStopExperience', 'u8'], ['safetyCar', 'u8'],
  ['safetyCarExperience', 'u8'], ['formationLap', 'u8'], ['formationLapExperience', 'u8'], ['redFlags', 'u8'],
  ['affectsLicenceLevelSolo', 'u8'], ['affectsLicenceLevelMP', 'u8'], ['numSessionsInWeekend', 'u8'],
  ['weekendStructure', 'u8', 12], ['sector2LapDistanceStart', 'f32'], ['sector3LapDistanceStart', 'f32'],
];

const LapDataCar: Schema = [
  ['lastLapTimeInMS', 'u32'], ['currentLapTimeInMS', 'u32'],
  ['sector1TimeMSPart', 'u16'], ['sector1TimeMinutesPart', 'u8'],
  ['sector2TimeMSPart', 'u16'], ['sector2TimeMinutesPart', 'u8'],
  ['deltaToCarInFrontMSPart', 'u16'], ['deltaToCarInFrontMinutesPart', 'u8'],
  ['deltaToRaceLeaderMSPart', 'u16'], ['deltaToRaceLeaderMinutesPart', 'u8'],
  ['lapDistance', 'f32'], ['totalDistance', 'f32'], ['safetyCarDelta', 'f32'],
  ['carPosition', 'u8'], ['currentLapNum', 'u8'], ['pitStatus', 'u8'], ['numPitStops', 'u8'], ['sector', 'u8'],
  ['currentLapInvalid', 'u8'], ['penalties', 'u8'], ['totalWarnings', 'u8'], ['cornerCuttingWarnings', 'u8'],
  ['numUnservedDriveThroughPens', 'u8'], ['numUnservedStopGoPens', 'u8'], ['gridPosition', 'u8'],
  ['driverStatus', 'u8'], ['resultStatus', 'u8'], ['pitLaneTimerActive', 'u8'], ['pitLaneTimeInLaneInMS', 'u16'],
  ['pitStopTimerInMS', 'u16'], ['pitStopShouldServePen', 'u8'], ['speedTrapFastestSpeed', 'f32'], ['speedTrapFastestLap', 'u8'],
];

const LiveryColour: Schema = [['red', 'u8'], ['green', 'u8'], ['blue', 'u8']];
const Participant: Schema = [
  ['aiControlled', 'u8'], ['driverId', 'u8'], ['networkId', 'u8'], ['teamId', 'u8'], ['myTeam', 'u8'],
  ['raceNumber', 'u8'], ['nationality', 'u8'], ['name', { str: 32 }], ['yourTelemetry', 'u8'],
  ['showOnlineNames', 'u8'], ['techLevel', 'u16'], ['platform', 'u8'], ['numColours', 'u8'],
  ['liveryColours', LiveryColour, 4],
];

const CarSetup: Schema = [
  ['frontWing', 'u8'], ['rearWing', 'u8'], ['onThrottle', 'u8'], ['offThrottle', 'u8'],
  ['frontCamber', 'f32'], ['rearCamber', 'f32'], ['frontToe', 'f32'], ['rearToe', 'f32'],
  ['frontSuspension', 'u8'], ['rearSuspension', 'u8'], ['frontAntiRollBar', 'u8'], ['rearAntiRollBar', 'u8'],
  ['frontSuspensionHeight', 'u8'], ['rearSuspensionHeight', 'u8'], ['brakePressure', 'u8'], ['brakeBias', 'u8'],
  ['engineBraking', 'u8'], ['rearLeftTyrePressure', 'f32'], ['rearRightTyrePressure', 'f32'],
  ['frontLeftTyrePressure', 'f32'], ['frontRightTyrePressure', 'f32'], ['ballast', 'u8'], ['fuelLoad', 'f32'],
];

const CarTelemetry: Schema = [
  ['speed', 'u16'], ['throttle', 'f32'], ['steer', 'f32'], ['brake', 'f32'], ['clutch', 'u8'], ['gear', 'i8'],
  ['engineRPM', 'u16'], ['drs', 'u8'], ['revLightsPercent', 'u8'], ['revLightsBitValue', 'u16'],
  ['brakesTemperature', 'u16', 4], ['tyresSurfaceTemperature', 'u8', 4], ['tyresInnerTemperature', 'u8', 4],
  ['engineTemperature', 'u16'], ['tyresPressure', 'f32', 4], ['surfaceType', 'u8', 4],
];

const CarStatus: Schema = [
  ['tractionControl', 'u8'], ['antiLockBrakes', 'u8'], ['fuelMix', 'u8'], ['frontBrakeBias', 'u8'],
  ['pitLimiterStatus', 'u8'], ['fuelInTank', 'f32'], ['fuelCapacity', 'f32'], ['fuelRemainingLaps', 'f32'],
  ['maxRPM', 'u16'], ['idleRPM', 'u16'], ['maxGears', 'u8'], ['drsAllowed', 'u8'], ['drsActivationDistance', 'u16'],
  ['actualTyreCompound', 'u8'], ['visualTyreCompound', 'u8'], ['tyresAgeLaps', 'u8'], ['vehicleFiaFlags', 'i8'],
  ['enginePowerICE', 'f32'], ['enginePowerMGUK', 'f32'], ['ersStoreEnergy', 'f32'], ['ersDeployMode', 'u8'],
  ['ersHarvestedThisLapMGUK', 'f32'], ['ersHarvestedThisLapMGUH', 'f32'], ['ersDeployedThisLap', 'f32'],
  ['networkPaused', 'u8'],
];

const FinalClassificationCar: Schema = [
  ['position', 'u8'], ['numLaps', 'u8'], ['gridPosition', 'u8'], ['points', 'u8'], ['numPitStops', 'u8'],
  ['resultStatus', 'u8'], ['resultReason', 'u8'], ['bestLapTimeInMS', 'u32'], ['totalRaceTime', 'f64'],
  ['penaltiesTime', 'u8'], ['numPenalties', 'u8'], ['numTyreStints', 'u8'],
  ['tyreStintsActual', 'u8', 8], ['tyreStintsVisual', 'u8', 8], ['tyreStintsEndLaps', 'u8', 8],
];

const CarDamage: Schema = [
  ['tyresWear', 'f32', 4], ['tyresDamage', 'u8', 4], ['brakesDamage', 'u8', 4], ['tyreBlisters', 'u8', 4],
  ['frontLeftWingDamage', 'u8'], ['frontRightWingDamage', 'u8'], ['rearWingDamage', 'u8'], ['floorDamage', 'u8'],
  ['diffuserDamage', 'u8'], ['sidepodDamage', 'u8'], ['drsFault', 'u8'], ['ersFault', 'u8'],
  ['gearBoxDamage', 'u8'], ['engineDamage', 'u8'], ['engineMGUHWear', 'u8'], ['engineESWear', 'u8'],
  ['engineCEWear', 'u8'], ['engineICEWear', 'u8'], ['engineMGUKWear', 'u8'], ['engineTCWear', 'u8'],
  ['engineBlown', 'u8'], ['engineSeized', 'u8'],
];

const LapHistory: Schema = [
  ['lapTimeInMS', 'u32'], ['sector1TimeMSPart', 'u16'], ['sector1TimeMinutesPart', 'u8'],
  ['sector2TimeMSPart', 'u16'], ['sector2TimeMinutesPart', 'u8'], ['sector3TimeMSPart', 'u16'],
  ['sector3TimeMinutesPart', 'u8'], ['lapValidBitFlags', 'u8'],
];
const TyreStintHistory: Schema = [['endLap', 'u8'], ['tyreActualCompound', 'u8'], ['tyreVisualCompound', 'u8']];

const TyreSet: Schema = [
  ['actualTyreCompound', 'u8'], ['visualTyreCompound', 'u8'], ['wear', 'u8'], ['available', 'u8'],
  ['recommendedSession', 'u8'], ['lifeSpan', 'u8'], ['usableLife', 'u8'], ['lapDeltaTime', 'i16'], ['fitted', 'u8'],
];

const TimeTrialSet: Schema = [
  ['carIdx', 'u8'], ['teamId', 'u8'], ['lapTimeInMS', 'u32'], ['sector1TimeInMS', 'u32'], ['sector2TimeInMS', 'u32'],
  ['sector3TimeInMS', 'u32'], ['tractionControl', 'u8'], ['gearboxAssist', 'u8'], ['antiLockBrakes', 'u8'],
  ['equalCarPerformance', 'u8'], ['customSetup', 'u8'], ['valid', 'u8'],
];

/** Corpo de cada pacote (sem o cabeçalho). */
export const Bodies: Partial<Record<PacketId, Schema>> = {
  [PacketId.Motion]: [['carMotionData', CarMotion, MAX_CARS]],
  [PacketId.Session]: SessionBody,
  [PacketId.LapData]: [['lapData', LapDataCar, MAX_CARS], ['timeTrialPBCarIdx', 'u8'], ['timeTrialRivalCarIdx', 'u8']],
  [PacketId.Event]: [['eventStringCode', { str: 4 }], ['details', 'u8', 12]],
  [PacketId.Participants]: [['numActiveCars', 'u8'], ['participants', Participant, MAX_CARS]],
  [PacketId.CarSetups]: [['carSetups', CarSetup, MAX_CARS], ['nextFrontWingValue', 'f32']],
  [PacketId.CarTelemetry]: [['carTelemetryData', CarTelemetry, MAX_CARS], ['mfdPanelIndex', 'u8'],
    ['mfdPanelIndexSecondaryPlayer', 'u8'], ['suggestedGear', 'i8']],
  [PacketId.CarStatus]: [['carStatusData', CarStatus, MAX_CARS]],
  [PacketId.FinalClassification]: [['numCars', 'u8'], ['classificationData', FinalClassificationCar, MAX_CARS]],
  [PacketId.CarDamage]: [['carDamageData', CarDamage, MAX_CARS]],
  [PacketId.SessionHistory]: [['carIdx', 'u8'], ['numLaps', 'u8'], ['numTyreStints', 'u8'], ['bestLapTimeLapNum', 'u8'],
    ['bestSector1LapNum', 'u8'], ['bestSector2LapNum', 'u8'], ['bestSector3LapNum', 'u8'],
    ['lapHistoryData', LapHistory, 100], ['tyreStintsHistoryData', TyreStintHistory, 8]],
  [PacketId.TyreSets]: [['carIdx', 'u8'], ['tyreSetData', TyreSet, 20], ['fittedIdx', 'u8']],
  [PacketId.MotionEx]: [
    ['suspensionPosition', 'f32', 4], ['suspensionVelocity', 'f32', 4], ['suspensionAcceleration', 'f32', 4],
    ['wheelSpeed', 'f32', 4], ['wheelSlipRatio', 'f32', 4], ['wheelSlipAngle', 'f32', 4], ['wheelLatForce', 'f32', 4],
    ['wheelLongForce', 'f32', 4], ['heightOfCOGAboveGround', 'f32'], ['localVelocityX', 'f32'], ['localVelocityY', 'f32'],
    ['localVelocityZ', 'f32'], ['angularVelocityX', 'f32'], ['angularVelocityY', 'f32'], ['angularVelocityZ', 'f32'],
    ['angularAccelerationX', 'f32'], ['angularAccelerationY', 'f32'], ['angularAccelerationZ', 'f32'],
    ['frontWheelsAngle', 'f32'], ['wheelVertForce', 'f32', 4], ['frontAeroHeight', 'f32'], ['rearAeroHeight', 'f32'],
    ['frontRollAngle', 'f32'], ['rearRollAngle', 'f32'], ['chassisYaw', 'f32'], ['chassisPitch', 'f32'],
    ['wheelCamber', 'f32', 4], ['wheelCamberGain', 'f32', 4]],
  [PacketId.TimeTrial]: [['playerSessionBestDataSet', TimeTrialSet], ['personalBestDataSet', TimeTrialSet], ['rivalDataSet', TimeTrialSet]],
  [PacketId.LapPositions]: [['numLaps', 'u8'], ['lapStart', 'u8'], ['positionForVehicleIdx', 'u8', 50 * MAX_CARS]],
};

/** Tamanhos oficiais (com cabeçalho). Servem para validar os esquemas e os pacotes recebidos. */
export const PACKET_SIZES: Record<number, number> = {
  0: 1349, 1: 753, 2: 1285, 3: 45, 4: 1284, 5: 1133, 6: 1352, 7: 1239, 8: 1042, 9: 954,
  10: 1041, 11: 1460, 12: 231, 13: 273, 14: 101, 15: 1131,
};

export const HEADER_SIZE = sizeOf(Header); // 29

// ---------- Tipos ----------
export interface PacketHeader {
  packetFormat: number; gameYear: number; gameMajorVersion: number; gameMinorVersion: number;
  packetVersion: number; packetId: number; sessionUID: bigint; sessionTime: number;
  frameIdentifier: number; overallFrameIdentifier: number; playerCarIndex: number; secondaryPlayerCarIndex: number;
}
export type Quad = [number, number, number, number];
export interface CarMotionData { worldPositionX: number; worldPositionY: number; worldPositionZ: number; worldVelocityX: number; worldVelocityY: number; worldVelocityZ: number; gForceLateral: number; gForceLongitudinal: number; gForceVertical: number; yaw: number; pitch: number; roll: number; [k: string]: number }
export interface MarshalZoneData { zoneStart: number; zoneFlag: number }
export interface WeatherForecastData { sessionType: number; timeOffset: number; weather: number; trackTemperature: number; trackTemperatureChange: number; airTemperature: number; airTemperatureChange: number; rainPercentage: number }
export interface SessionData {
  weather: number; trackTemperature: number; airTemperature: number; totalLaps: number; trackLength: number;
  sessionType: number; trackId: number; formula: number; sessionTimeLeft: number; sessionDuration: number;
  pitSpeedLimit: number; gamePaused: number; numMarshalZones: number; marshalZones: MarshalZoneData[];
  safetyCarStatus: number; numWeatherForecastSamples: number; weatherForecastSamples: WeatherForecastData[];
  forecastAccuracy: number; pitStopWindowIdealLap: number; pitStopWindowLatestLap: number; pitStopRejoinPosition: number;
  numSafetyCarPeriods: number; numVirtualSafetyCarPeriods: number; numRedFlagPeriods: number;
  sector2LapDistanceStart: number; sector3LapDistanceStart: number; [k: string]: unknown;
}
export interface LapDataEntry {
  lastLapTimeInMS: number; currentLapTimeInMS: number; sector1TimeMSPart: number; sector1TimeMinutesPart: number;
  sector2TimeMSPart: number; sector2TimeMinutesPart: number; deltaToCarInFrontMSPart: number; deltaToCarInFrontMinutesPart: number;
  deltaToRaceLeaderMSPart: number; deltaToRaceLeaderMinutesPart: number; lapDistance: number; totalDistance: number;
  safetyCarDelta: number; carPosition: number; currentLapNum: number; pitStatus: number; numPitStops: number; sector: number;
  currentLapInvalid: number; penalties: number; totalWarnings: number; cornerCuttingWarnings: number;
  numUnservedDriveThroughPens: number; numUnservedStopGoPens: number; gridPosition: number; driverStatus: number;
  resultStatus: number; pitLaneTimerActive: number; pitLaneTimeInLaneInMS: number; pitStopTimerInMS: number;
  pitStopShouldServePen: number; speedTrapFastestSpeed: number; speedTrapFastestLap: number;
}
export interface ParticipantData { aiControlled: number; driverId: number; networkId: number; teamId: number; myTeam: number; raceNumber: number; nationality: number; name: string; yourTelemetry: number; showOnlineNames: number; techLevel: number; platform: number; numColours: number; liveryColours: { red: number; green: number; blue: number }[] }
export interface CarSetupData { frontWing: number; rearWing: number; onThrottle: number; offThrottle: number; frontCamber: number; rearCamber: number; frontToe: number; rearToe: number; frontSuspension: number; rearSuspension: number; frontAntiRollBar: number; rearAntiRollBar: number; frontSuspensionHeight: number; rearSuspensionHeight: number; brakePressure: number; brakeBias: number; engineBraking: number; rearLeftTyrePressure: number; rearRightTyrePressure: number; frontLeftTyrePressure: number; frontRightTyrePressure: number; ballast: number; fuelLoad: number }
export interface CarTelemetryData { speed: number; throttle: number; steer: number; brake: number; clutch: number; gear: number; engineRPM: number; drs: number; revLightsPercent: number; revLightsBitValue: number; brakesTemperature: Quad; tyresSurfaceTemperature: Quad; tyresInnerTemperature: Quad; engineTemperature: number; tyresPressure: Quad; surfaceType: Quad }
export interface CarStatusData { tractionControl: number; antiLockBrakes: number; fuelMix: number; frontBrakeBias: number; pitLimiterStatus: number; fuelInTank: number; fuelCapacity: number; fuelRemainingLaps: number; maxRPM: number; idleRPM: number; maxGears: number; drsAllowed: number; drsActivationDistance: number; actualTyreCompound: number; visualTyreCompound: number; tyresAgeLaps: number; vehicleFiaFlags: number; enginePowerICE: number; enginePowerMGUK: number; ersStoreEnergy: number; ersDeployMode: number; ersHarvestedThisLapMGUK: number; ersHarvestedThisLapMGUH: number; ersDeployedThisLap: number; networkPaused: number }
export interface CarDamageData { tyresWear: Quad; tyresDamage: Quad; brakesDamage: Quad; tyreBlisters: Quad; frontLeftWingDamage: number; frontRightWingDamage: number; rearWingDamage: number; floorDamage: number; diffuserDamage: number; sidepodDamage: number; drsFault: number; ersFault: number; gearBoxDamage: number; engineDamage: number; engineMGUHWear: number; engineESWear: number; engineCEWear: number; engineICEWear: number; engineMGUKWear: number; engineTCWear: number; engineBlown: number; engineSeized: number }
export interface LapHistoryData { lapTimeInMS: number; sector1TimeMSPart: number; sector1TimeMinutesPart: number; sector2TimeMSPart: number; sector2TimeMinutesPart: number; sector3TimeMSPart: number; sector3TimeMinutesPart: number; lapValidBitFlags: number }
export interface SessionHistoryData { carIdx: number; numLaps: number; numTyreStints: number; bestLapTimeLapNum: number; bestSector1LapNum: number; bestSector2LapNum: number; bestSector3LapNum: number; lapHistoryData: LapHistoryData[]; tyreStintsHistoryData: { endLap: number; tyreActualCompound: number; tyreVisualCompound: number }[] }
export interface TyreSetData { actualTyreCompound: number; visualTyreCompound: number; wear: number; available: number; recommendedSession: number; lifeSpan: number; usableLife: number; lapDeltaTime: number; fitted: number }
export interface MotionExData { suspensionPosition: Quad; suspensionVelocity: Quad; suspensionAcceleration: Quad; wheelSpeed: Quad; wheelSlipRatio: Quad; wheelSlipAngle: Quad; wheelLatForce: Quad; wheelLongForce: Quad; heightOfCOGAboveGround: number; localVelocityX: number; localVelocityY: number; localVelocityZ: number; angularVelocityX: number; angularVelocityY: number; angularVelocityZ: number; angularAccelerationX: number; angularAccelerationY: number; angularAccelerationZ: number; frontWheelsAngle: number; wheelVertForce: Quad; frontAeroHeight: number; rearAeroHeight: number; frontRollAngle: number; rearRollAngle: number; chassisYaw: number; chassisPitch: number; wheelCamber: Quad; wheelCamberGain: Quad }
export interface FinalClassificationEntry { position: number; numLaps: number; gridPosition: number; points: number; numPitStops: number; resultStatus: number; resultReason: number; bestLapTimeInMS: number; totalRaceTime: number; penaltiesTime: number; numPenalties: number; numTyreStints: number; tyreStintsActual: number[]; tyreStintsVisual: number[]; tyreStintsEndLaps: number[] }

export type GameEvent =
  | { code: 'SSTA' | 'SEND' | 'DRSE' | 'CHQF' | 'LGOT' | 'RDFL' | 'DTSV' | 'SGSV' | 'TMPT' }
  | { code: 'DRSD'; reason: number }
  | { code: 'FTLP'; vehicleIdx: number; lapTime: number }
  | { code: 'RTMT'; vehicleIdx: number; reason: number }
  | { code: 'RCWN'; vehicleIdx: number }
  | { code: 'PENA'; penaltyType: number; infringementType: number; vehicleIdx: number; otherVehicleIdx: number; time: number; lapNum: number; placesGained: number }
  | { code: 'SPTP'; vehicleIdx: number; speed: number; isOverallFastestInSession: number; isDriverFastestInSession: number; fastestVehicleIdxInSession: number; fastestSpeedInSession: number }
  | { code: 'STLG'; numLights: number }
  | { code: 'FLBK'; flashbackFrameIdentifier: number; flashbackSessionTime: number }
  | { code: 'BUTN'; buttonStatus: number }
  | { code: 'OVTK'; overtakingVehicleIdx: number; beingOvertakenVehicleIdx: number }
  | { code: 'SCAR'; safetyCarType: number; eventType: number }
  | { code: 'COLL'; vehicle1Idx: number; vehicle2Idx: number }
  | { code: string };

export type Packet =
  | { id: PacketId.Motion; header: PacketHeader; carMotionData: CarMotionData[] }
  | { id: PacketId.Session; header: PacketHeader; session: SessionData }
  | { id: PacketId.LapData; header: PacketHeader; lapData: LapDataEntry[]; timeTrialPBCarIdx: number; timeTrialRivalCarIdx: number }
  | { id: PacketId.Event; header: PacketHeader; event: GameEvent }
  | { id: PacketId.Participants; header: PacketHeader; numActiveCars: number; participants: ParticipantData[] }
  | { id: PacketId.CarSetups; header: PacketHeader; carSetups: CarSetupData[]; nextFrontWingValue: number }
  | { id: PacketId.CarTelemetry; header: PacketHeader; carTelemetryData: CarTelemetryData[]; mfdPanelIndex: number; suggestedGear: number }
  | { id: PacketId.CarStatus; header: PacketHeader; carStatusData: CarStatusData[] }
  | { id: PacketId.FinalClassification; header: PacketHeader; numCars: number; classificationData: FinalClassificationEntry[] }
  | { id: PacketId.CarDamage; header: PacketHeader; carDamageData: CarDamageData[] }
  | { id: PacketId.SessionHistory; header: PacketHeader; history: SessionHistoryData }
  | { id: PacketId.TyreSets; header: PacketHeader; carIdx: number; tyreSetData: TyreSetData[]; fittedIdx: number }
  | { id: PacketId.MotionEx; header: PacketHeader; motionEx: MotionExData }
  | { id: PacketId.TimeTrial; header: PacketHeader; [k: string]: unknown }
  | { id: PacketId.LapPositions; header: PacketHeader; numLaps: number; lapStart: number; positionForVehicleIdx: number[] };

export type DecodeResult =
  | { ok: true; packet: Packet }
  | { ok: false; reason: 'short' | 'format' | 'size' | 'unknown'; format?: number; id?: number };

function decodeEvent(code: string, d: Buffer): GameEvent {
  switch (code) {
    case 'FTLP': return { code, vehicleIdx: d[0], lapTime: d.readFloatLE(1) };
    case 'RTMT': return { code, vehicleIdx: d[0], reason: d[1] };
    case 'DRSD': return { code, reason: d[0] };
    case 'TMPT': case 'RCWN': return { code: code as 'RCWN', vehicleIdx: d[0] };
    case 'PENA': return { code, penaltyType: d[0], infringementType: d[1], vehicleIdx: d[2], otherVehicleIdx: d[3], time: d[4], lapNum: d[5], placesGained: d[6] };
    case 'SPTP': return { code, vehicleIdx: d[0], speed: d.readFloatLE(1), isOverallFastestInSession: d[5], isDriverFastestInSession: d[6], fastestVehicleIdxInSession: d[7], fastestSpeedInSession: d.readFloatLE(8) };
    case 'STLG': return { code, numLights: d[0] };
    case 'DTSV': case 'SGSV': return { code } as GameEvent;
    case 'FLBK': return { code, flashbackFrameIdentifier: d.readUInt32LE(0), flashbackSessionTime: d.readFloatLE(4) };
    case 'BUTN': return { code, buttonStatus: d.readUInt32LE(0) };
    case 'OVTK': return { code, overtakingVehicleIdx: d[0], beingOvertakenVehicleIdx: d[1] };
    case 'SCAR': return { code, safetyCarType: d[0], eventType: d[1] };
    case 'COLL': return { code, vehicle1Idx: d[0], vehicle2Idx: d[1] };
    default: return { code };
  }
}

export function peekHeader(buf: Buffer): PacketHeader | null {
  if (buf.length < HEADER_SIZE) return null;
  return read<PacketHeader>(buf, 0, Header);
}

/** Descodifica um datagrama do F1 25. Rejeita outros formatos e tamanhos inesperados. */
export function decodePacket(buf: Buffer): DecodeResult {
  if (buf.length < HEADER_SIZE) return { ok: false, reason: 'short' };
  const format = buf.readUInt16LE(0);
  if (format !== PACKET_FORMAT) return { ok: false, reason: 'format', format };
  const header = read<PacketHeader>(buf, 0, Header);
  const id = header.packetId as PacketId;
  const body = Bodies[id];
  if (!body) return { ok: false, reason: 'unknown', id };
  if (buf.length < HEADER_SIZE + sizeOf(body)) return { ok: false, reason: 'size', id };
  const b = read<Record<string, any>>(buf, HEADER_SIZE, body);
  switch (id) {
    case PacketId.Session: return { ok: true, packet: { id, header, session: b as SessionData } };
    case PacketId.Event: {
      const code = String(b.eventStringCode);
      return { ok: true, packet: { id, header, event: decodeEvent(code, buf.subarray(HEADER_SIZE + 4, HEADER_SIZE + 16)) } };
    }
    case PacketId.SessionHistory: return { ok: true, packet: { id, header, history: b as SessionHistoryData } };
    case PacketId.MotionEx: return { ok: true, packet: { id, header, motionEx: b as MotionExData } };
    default: return { ok: true, packet: { id, header, ...b } as Packet };
  }
}

// ---------- Codificação (usada pelo simulador e pelos testes) ----------
export function encodePacket(id: PacketId, header: Partial<PacketHeader>, body: Record<string, unknown>): Buffer {
  const schema = Bodies[id];
  if (!schema) throw new Error('Pacote sem esquema: ' + id);
  const h = encode(Header, {
    packetFormat: PACKET_FORMAT, gameYear: 25, gameMajorVersion: 1, gameMinorVersion: 0, packetVersion: 1,
    sessionUID: 0n, sessionTime: 0, frameIdentifier: 0, overallFrameIdentifier: 0, playerCarIndex: 0,
    secondaryPlayerCarIndex: 255, ...header, packetId: id,
  });
  let b: Buffer;
  if (id === PacketId.Event) {
    b = Buffer.alloc(16);
    b.write(String(body.code ?? '').padEnd(4, ' ').slice(0, 4), 0, 'ascii');
    const d = body.details;
    if (Buffer.isBuffer(d)) d.copy(b, 4, 0, 12);
  } else {
    b = encode(schema, body);
  }
  return Buffer.concat([h, b]);
}
