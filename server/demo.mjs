const speedProfile = [
  285, 305, 316, 298, 242, 191, 218, 222, 164, 106, 122, 179, 232, 282, 309,
  318, 270, 184, 148, 176, 226, 269, 287, 299, 278, 231, 246, 216, 191, 238,
  283, 309, 325, 297, 229, 154, 114, 150, 191, 223, 266, 291, 312,
];

function makeTrace(reference = false) {
  return Array.from({ length: 241 }, (_, i) => {
    const x = i / 240;
    const index = x * (speedProfile.length - 1);
    const a = speedProfile[Math.floor(index)];
    const b = speedProfile[Math.min(Math.floor(index) + 1, speedProfile.length - 1)];
    const slope = b - a;
    const speed = a + slope * (index % 1) + 2.4 * Math.sin(i / 2) + (reference ? 9 * Math.cos(i / 18) : 0);
    return {
      x, speed, throttle: slope > 0 ? Math.min(100, 68 + slope) : Math.max(0, 87 + slope * 2.2),
      brake: slope < -22 ? Math.min(100, -slope * 1.5) : 0,
    };
  });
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
const map = [[142, 183], [91, 175], [76, 165], [73, 152], [88, 131], [118, 106],
  [127, 94], [125, 85], [93, 83], [75, 72], [81, 60], [116, 57], [174, 54], [217, 40], [239, 35],
  [263, 46], [268, 64], [254, 79], [246, 92], [257, 107], [286, 112], [299, 126],
  [292, 143], [272, 162], [243, 176], [218, 173], [195, 156], [179, 155], [165, 176], [142, 183]];
const startedAt = Date.now();
let scenario = 'Corrida';
let epoch = 0;
let nextId = 3;
let incidents = [];
const intro = [
  { id: 2, text: 'Leclerc à frente, oito décimas. Mantém o ritmo.', priority: 1, at: startedAt - 75_000 },
  { id: 1, text: 'Pneus médios. Ritmo estável, vamos prolongar o stint.', priority: 1, at: startedAt - 140_000 },
];

export function chooseScenario(type) {
  if (!['Treino', 'Qualificação', 'Corrida'].includes(type)) return;
  scenario = type;
  epoch++;
  incidents = [];
}

export function demoIncident() {
  incidents = [{ id: nextId++, text: 'Safety Car em pista. Confirma o delta no jogo.', priority: 3, at: Date.now() }];
}

export function demoSnapshot() {
  const now = Date.now();
  const t = (now - startedAt) / 1000;
  const x = 0.36 + (t % 91) / 144;
  const point = trace[Math.floor(x * (trace.length - 1))];
  const safety = incidents.length && now - incidents[0].at < 22_000;
  const speed = safety ? Math.round(145 + 4 * Math.sin(t)) : Math.round(point.speed);
  const car = {
    speed, throttle: Math.round(point.throttle), brake: Math.round(point.brake),
    gear: Math.max(2, Math.min(8, Math.round(speed / 44))), rpm: Math.floor(10482 + Math.sin(t) * 600),
    maxRpm: 12500, drs: !safety && point.throttle > 90 && speed > 280,
    compound: 'Médio', tyreAge: 11, wear: [23, 21, 28, 26], temp: [92, 91, 96, 95],
    fuel: 34.7, fuelLaps: 19.6, ers: 68, lap: 12, position: 4, sector: Math.min(3, 1 + Math.floor(x * 3)),
    distance: x * 5891, lastLap: 91284, currentLap: 91000 * x, gap: 842, leaderGap: 3945,
  };
  return {
    mode: 'demo', connected: true, active: true, age: null, epoch,
    session: {
      type: scenario, track: 'Silverstone', totalLaps: scenario === 'Corrida' ? 26 : 0, trackLength: 5891,
      airTemp: 24, trackTemp: 36, weather: 0, safety: safety ? 1 : 0,
      idealPit: 15, latestPit: 18, rejoin: 9, secondsLeft: 905,
    },
    car, trace, bestTrace, map, history, timing, ahead: timing[2],
    alerts: [...incidents, ...(scenario === 'Corrida' ? intro : [])],
    lastLap: 91284, best: 90742,
    setup: { frontWing: 27, rearWing: 24, differentialOn: 65, differentialOff: 50 },
  };
}
