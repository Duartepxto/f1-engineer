const speedProfile = [
  285, 305, 316, 298, 242, 191, 218, 222, 164, 106, 122, 179, 232, 282, 309,
  318, 270, 184, 148, 176, 226, 269, 287, 299, 278, 231, 246, 216, 191, 238,
  283, 309, 325, 297, 229, 154, 114, 150, 191, 223, 266, 291, 312,
];

function makeTrace(reference = false) {
  const segments = 600;
  const points = Array.from({ length: segments + 1 }, (_, i) => {
    const x = i / segments;
    const local = reference ? x + 0.005 * Math.sin(x * Math.PI * 4) : x;
    const index = local * (speedProfile.length - 1);
    const a = speedProfile[Math.floor(index)];
    const b = speedProfile[Math.min(Math.floor(index) + 1, speedProfile.length - 1)];
    const slope = b - a;
    const speed = a + slope * (index % 1) + 1.1 * Math.sin(i / 2) + (reference ? 12 * Math.cos(i / 25) : 0);
    return {
      x, speed, throttle: slope > 0 ? Math.min(100, 42 + slope + 42 * (index % 1)) : Math.max(0, 96 + slope * 3),
      brake: slope < -22 ? Math.min(100, -slope * 2.1 * Math.sin((index % 1) * Math.PI)) : 0,
      gear: Math.max(2, Math.min(8, Math.round(speed / 39))),
    };
  });
  let elapsed = 0;
  points.forEach((point, i) => {
    if (i) elapsed += 5891 / segments / point.speed * 3600;
    point.elapsed = elapsed;
  });
  const targetTime = reference ? 90742 : 91284;
  points.forEach((point) => { point.elapsed *= targetTime / elapsed; });
  return points;
}

const trace = makeTrace();
const bestTrace = makeTrace(true);
const history = [92235, 91436, 91629, 91118, 90742, 91036, 91249, 90894, 91310, 91082, 91284]
  .map((time, i) => ({ lap: i + 1, time, valid: true }));
const grid = [
  ['VER', 'Max Verstappen', 0, 90577, '#637fff'],
  ['NOR', 'Lando Norris', 1284, 91013, '#ff9b63'],
  ['LEC', 'Charles Leclerc', 3_103, 91068, '#ff6978'],
  ['YOU', 'Duarte', 3_945, 91284, '#5ef5bc'],
  ['PIA', 'Oscar Piastri', 5_403, 91290, '#ff9b63'],
  ['RUS', 'George Russell', 7_714, 91317, '#54cddc'],
];
const timing = grid.map(([code, name, leaderGap, lastLap, color], i) => ({
  position: i + 1, code, name, leaderGap, lastLap, color, me: i === 3,
  gap: i > 0 ? leaderGap - grid[i - 1][2] : 0,
}));
const outline = [[142, 183], [91, 175], [76, 165], [73, 152], [88, 131], [118, 106],
  [127, 94], [125, 85], [93, 83], [75, 72], [81, 60], [116, 57], [174, 54], [217, 40], [239, 35],
  [263, 46], [268, 64], [254, 79], [246, 92], [257, 107], [286, 112], [299, 126],
  [292, 143], [272, 162], [243, 176], [218, 173], [195, 156], [179, 155], [165, 176], [142, 183]];
let mapDistance = 0;
const map = outline.map(([x, y], i) => {
  if (i) mapDistance += Math.hypot(x - outline[i - 1][0], y - outline[i - 1][1]);
  return [x, y, mapDistance];
});
map.forEach((point) => { point[2] /= mapDistance; });
const startedAt = Date.now();
let scenario = 'Corrida';
let epoch = 0;
let nextId = 3;
let incidents = [];
const intro = [
  { id: 2, text: 'Leclerc ahead, eight tenths. Keep this pace.', priority: 1, at: startedAt - 75_000 },
  { id: 1, text: 'Mediums are holding up. We’ll extend this stint.', priority: 1, at: startedAt - 140_000 },
];

export function chooseScenario(type) {
  if (!['Treino', 'Qualificação', 'Corrida'].includes(type)) return;
  scenario = type;
  epoch++;
  incidents = [];
}

export function demoIncident() {
  incidents = [{ id: nextId++, text: 'Safety car deployed. Keep to the delta.', priority: 3, at: Date.now() }];
}

export function demoSnapshot() {
  const now = Date.now();
  const t = (now - startedAt) / 1000;
  const x = (0.38 + (t % 91) / 91) % 1;
  const point = trace[Math.floor(x * (trace.length - 1))];
  const safety = incidents.length && now - incidents[0].at < 22_000;
  const speed = safety ? Math.round(145 + 4 * Math.sin(t)) : Math.round(point.speed);
  const car = {
    speed, throttle: Math.round(point.throttle), brake: Math.round(point.brake),
    gear: Math.max(2, Math.min(8, Math.round(speed / 39))), rpm: Math.floor(10482 + Math.sin(t) * 600),
    maxRpm: 12500, drs: !safety && point.throttle > 90 && speed > 280,
    compound: 'Médio', tyreAge: 11, wear: [23, 21, 28, 26], temp: [92, 91, 96, 95],
    fuel: 34.7, fuelLaps: 19.6, ers: 68, lap: 12, position: 4, sector: x < 0.29 ? 1 : x < 0.68 ? 2 : 3,
    pressures: [24.1, 24, 22.8, 22.9], engineTemp: 105,
    damage: { frontLeftWing: 2, frontRightWing: 0, rearWing: 0, floor: 0, diffuser: 0, sidepod: 0, gearbox: 0, engine: 0 },
    engineWear: { 'MGU-H': 4, ES: 2, CE: 2, ICE: 7, 'MGU-K': 5, TC: 6 },
    distance: x * 5891, lastLap: 91284, currentLap: point.elapsed, gap: 842, leaderGap: 3945,
  };
  return {
    mode: 'demo', connected: true, active: true, age: null, epoch,
    teamTheme: { name: 'McLaren (simulação)', color: '#ff9f42' },
    identity: { teamId: 8, number: 4, team: 'McLaren', techLevel: null },
    peakSpeed: Math.round(Math.max(...trace.map((sample) => sample.speed))),
    session: {
      type: scenario, track: 'Silverstone', totalLaps: scenario === 'Corrida' ? 26 : 0, trackLength: 5891,
      airTemp: 24, trackTemp: 36, weather: 0, safety: safety ? 1 : 0, sectors: [1708, 4006],
      idealPit: 15, latestPit: 18, rejoin: 9, secondsLeft: 905,
    },
    car, trace, bestTrace, bestTraceLap: 5, bestTraceTime: 90742, map, history, timing, ahead: timing[2],
    alerts: [...incidents, ...(scenario === 'Corrida' ? intro : [])],
    lastLap: 91284, best: 90742,
    setup: {
      frontWing: 27, rearWing: 24, differentialOn: 65, differentialOff: 50, frontCamber: -3.2, rearCamber: -1.7,
      frontToe: 0.05, rearToe: 0.12, frontSuspension: 35, rearSuspension: 7, frontAntiRoll: 10, rearAntiRoll: 6,
      frontRideHeight: 24, rearRideHeight: 49, brakePressure: 100, brakeBias: 55, engineBraking: 60,
      tyrePressures: [23.0, 23.0, 21.4, 21.4], fuelLoad: 48.2, ballast: 0,
    },
  };
}
