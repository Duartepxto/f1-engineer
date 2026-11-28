const HEADER = 29;
const PACKET_SIZES = [1349, 753, 1285, 45, 1284, 1133, 1352, 1239, 1042, 954, 1041, 1460];
const tracks = {
  0: 'Albert Park', 2: 'Shanghai', 3: 'Bahrain', 4: 'Barcelona', 5: 'Monaco',
  6: 'Montréal', 7: 'Silverstone', 9: 'Hungaroring', 10: 'Spa-Francorchamps',
  11: 'Monza', 12: 'Suzuka', 13: 'Yas Marina', 14: 'Austin', 15: 'Interlagos',
  16: 'Red Bull Ring', 17: 'Singapura', 19: 'México', 20: 'Baku', 26: 'Zandvoort',
  27: 'Imola', 29: 'Jeddah', 30: 'Miami', 31: 'Las Vegas', 32: 'Lusail',
};
const compounds = { 7: 'Intermédio', 8: 'Chuva', 16: 'Macio', 17: 'Médio', 18: 'Duro' };
const teamAccents = [
  ['Mercedes', '#27f4d2'], ['Ferrari', '#ff535a'], ['Red Bull Racing', '#6692ff'],
  ['Williams', '#4bb3ff'], ['Aston Martin', '#43be9c'], ['Alpine', '#ff8bc4'],
  ['Racing Bulls', '#83a5ff'], ['Haas', '#e3e5ed'], ['McLaren', '#ff9f42'], ['Sauber', '#65e66e'],
];
const wheels = [2, 3, 0, 1]; // EA order is RL, RR, FL, FR.
export const validNumber = (value) => Number.isFinite(value) ? value : null;
const pct = (value) => Number.isFinite(value) ? Math.round(Math.max(0, Math.min(100, value))) : null;
const sessionName = (type) => {
  if (type >= 1 && type <= 4) return 'Treino';
  if (type >= 5 && type <= 14) return 'Qualificação';
  if (type >= 15 && type <= 17) return 'Corrida';
  return type === 18 ? 'Contrarrelógio' : 'Sessão';
};
const atEachCar = (start, stride, read) => Array.from({ length: 22 }, (_, i) => read(start + i * stride, i));

function participantTheme(teamId, colours) {
  const team = teamAccents[teamId >= 185 && teamId <= 194 ? teamId - 185 : teamId];
  if (team) return { name: team[0], color: team[1] };
  // Prefer a visible livery detail over a nearly black or neutral base coat.
  const livery = colours.find((rgb) => Math.max(...rgb) >= 150 && Math.max(...rgb) - Math.min(...rgb) >= 45)
    ?? colours.find((rgb) => Math.max(...rgb) >= 100);
  if (!livery) return null;
  const color = '#' + livery.map((component) => component.toString(16).padStart(2, '0')).join('');
  return { name: teamId === 104 ? 'My Team' : 'Pintura do carro', color };
}

export function decode(packet) {
  if (packet.length < HEADER || packet.readUInt16LE(0) !== 2025 || packet[5] !== 1) return null;
  const id = packet[6];
  const player = packet[27];
  if (!PACKET_SIZES[id] || packet.length !== PACKET_SIZES[id] || player >= 22) return null;
  const u16 = (p) => packet.readUInt16LE(p);
  const u32 = (p) => packet.readUInt32LE(p);
  const f32 = (p) => validNumber(packet.readFloatLE(p));
  const name = (p) => packet.toString('utf8', p, p + 32).split('\0')[0].trim();
  const base = { id, uid: packet.readBigUInt64LE(7).toString(), frame: u32(23), player };
  let value;
  let p;
  switch (id) {
    case 0:
      value = atEachCar(HEADER, 60, (o) => [f32(o), f32(o + 8)]);
      break;
    case 1:
      value = {
        type: sessionName(packet[35]), track: tracks[packet[36]] ?? 'Circuito ' + packet[36],
        trackId: packet[36], trackLength: u16(33), totalLaps: packet[32], secondsLeft: u16(38),
        trackTemp: packet.readInt8(30), airTemp: packet.readInt8(31), weather: packet[29],
        paused: Boolean(packet[43]), spectating: Boolean(packet[44]), safety: packet[153],
        network: Boolean(packet[154]), idealPit: packet[682], latestPit: packet[683], rejoin: packet[684],
        sectors: [f32(745), f32(749)],
      };
      break;
    case 2:
      value = atEachCar(HEADER, 57, (o) => ({
        lastLap: u32(o), currentLap: u32(o + 4), gap: u16(o + 14) + packet[o + 16] * 60000,
        leaderGap: u16(o + 17) + packet[o + 19] * 60000, distance: f32(o + 20),
        position: packet[o + 32], lap: packet[o + 33], pit: packet[o + 34], pitStops: packet[o + 35],
        sector: packet[o + 36] + 1,
        invalid: Boolean(packet[o + 37]), drivingStatus: packet[o + 44], result: packet[o + 45],
      }));
      break;
    case 3:
      value = { code: packet.toString('ascii', 29, 33), data: Array.from(packet.subarray(33)) };
      break;
    case 4:
      value = atEachCar(30, 57, (o) => {
        const colours = Array.from({ length: Math.min(packet[o + 44], 4) }, (_, i) =>
          Array.from(packet.subarray(o + 45 + i * 3, o + 48 + i * 3)));
        return {
          name: name(o + 7), number: packet[o + 5], teamId: packet[o + 3], myTeam: packet[o + 4] === 1,
          techLevel: u16(o + 41) || null, theme: packet[29] ? participantTheme(packet[o + 3], colours) : null,
        };
      });
      break;
    case 5:
      p = HEADER + player * 50;
      value = packet.subarray(p, p + 50).some(Boolean) ? {
        frontWing: packet[p], rearWing: packet[p + 1], differentialOn: packet[p + 2],
        differentialOff: packet[p + 3], frontCamber: f32(p + 4), rearCamber: f32(p + 8),
        frontToe: f32(p + 12), rearToe: f32(p + 16), frontSuspension: packet[p + 20], rearSuspension: packet[p + 21],
        frontAntiRoll: packet[p + 22], rearAntiRoll: packet[p + 23],
        frontRideHeight: packet[p + 24], rearRideHeight: packet[p + 25],
        brakePressure: packet[p + 26], brakeBias: packet[p + 27], engineBraking: packet[p + 28],
        tyrePressures: wheels.map((w) => f32(p + 29 + w * 4)),
        ballast: packet[p + 45], fuelLoad: f32(p + 46),
      } : null;
      break;
    case 6:
      p = HEADER + player * 60;
      value = {
        speed: u16(p), throttle: pct(f32(p + 2) * 100), brake: pct(f32(p + 10) * 100),
        gear: packet.readInt8(p + 15), rpm: u16(p + 16), drs: Boolean(packet[p + 18]),
        temp: wheels.map((w) => packet[p + 30 + w]), innerTemp: wheels.map((w) => packet[p + 34 + w]),
        engineTemp: u16(p + 38), pressures: wheels.map((w) => f32(p + 40 + w * 4)),
      };
      break;
    case 7:
      p = HEADER + player * 55;
      value = {
        fuel: f32(p + 5), fuelLaps: f32(p + 13), maxRpm: u16(p + 17),
        compound: compounds[packet[p + 26]] ?? null, tyreAge: packet[p + 27],
        ers: f32(p + 37) === null ? null : pct(f32(p + 37) / 40000),
        flag: packet.readInt8(p + 28), powerIceW: f32(p + 29), powerMgukW: f32(p + 33),
      };
      break;
    case 10:
      p = HEADER + player * 46;
      value = {
        wear: wheels.map((w) => pct(f32(p + w * 4))),
        wingDamage: Math.max(packet[p + 28], packet[p + 29]),
        damage: {
          frontLeftWing: packet[p + 28], frontRightWing: packet[p + 29], rearWing: packet[p + 30],
          floor: packet[p + 31], diffuser: packet[p + 32], sidepod: packet[p + 33],
          gearbox: packet[p + 36], engine: packet[p + 37],
        },
        engineWear: {
          'MGU-H': packet[p + 38], ES: packet[p + 39], CE: packet[p + 40],
          ICE: packet[p + 41], 'MGU-K': packet[p + 42], TC: packet[p + 43],
        },
      };
      break;
    case 11: {
      if (packet[29] !== player) return null;
      const best = packet[32];
      value = {
        best: best >= 1 && best <= 100 ? u32(36 + (best - 1) * 14) : null,
        laps: Array.from({ length: Math.min(packet[30], 100) }, (_, i) => {
          const offset = 36 + i * 14;
          return { lap: i + 1, time: u32(offset), valid: Boolean(packet[offset + 13] & 1) };
        }).filter((lap) => lap.time > 0),
      };
      break;
    }
    default:
      return null;
  }
  return { ...base, value };
}

export function radioLapTime(ms) {
  const minutes = Math.floor(ms / 60000);
  const seconds = Math.floor(ms % 60000 / 1000);
  const digits = String(ms % 1000).padStart(3, '0').split('').join(' ');
  return (minutes ? minutes + ' minute' + (minutes === 1 ? ' ' : 's ') : '') + seconds + ' point ' + digits;
}

const empty = () => ({
  session: {}, car: {}, timing: [], trace: [], map: [], history: [],
  alerts: [], lastLap: null, best: null, ahead: null,
});

const streams = { session: [1, 1800], timing: [2, 1000], inputs: [6, 1000], systems: [7, 1000], tyres: [10, 1500], motion: [0, 1000], setup: [5, 1800] };
const liveFields = {
  timing: ['lastLap', 'currentLap', 'gap', 'leaderGap', 'distance', 'position', 'lap', 'pit', 'pitStops', 'sector', 'invalid', 'drivingStatus', 'result'],
  inputs: ['speed', 'throttle', 'brake', 'gear', 'rpm', 'drs', 'temp', 'innerTemp', 'engineTemp', 'pressures'],
  systems: ['fuel', 'fuelLaps', 'maxRpm', 'compound', 'tyreAge', 'ers', 'flag', 'powerIceW', 'powerMgukW'],
  tyres: ['wear', 'wingDamage', 'damage', 'engineWear'],
};

export class Telemetry {
  data = empty();
  seen = new Map();
  received = new Map();
  frames = new Map();
  lastAt = 0;
  alertId = 0;
  revision = 0;
  epoch = 0;
  retiredUids = new Set();
  names = [];

  reset(uid) {
    this.uid = uid;
    this.epoch++;
    this.data = empty();
    this.seen.clear();
    this.received.clear();
    this.frames.clear();
    this.names = [];
    this.lastAt = 0;
    this.minFrame = null;
    this.lastTraceAt = 0;
    this.lastMapAt = 0;
    this.bestTrace = [];
    this.bestTraceTime = null;
    this.bestTraceLap = null;
    this.wingWarning = false;
    this.pitWindowCall = false;
    this.invalidLap = null;
    this.traceLap = null;
    this.traceValid = null;
  }

  alignFrame(id, frame, player, value, now) {
    const state = this.data;
    const slot = this.frames.get(frame) ?? {};
    if (id === 0) {
      if (!value[player].every(Number.isFinite)) return;
      state.mapCar = value[player];
      slot.motion = value[player];
    }
    if (id === 2) slot.lap = value[player];
    if (id === 6) slot.inputs = value;
    this.frames.set(frame, slot);
    if (this.frames.size > 64) this.frames.delete(this.frames.keys().next().value);
    const lap = slot.lap;
    const length = state.session.trackLength;
    if (!length || !lap || lap.lap !== this.traceLap || lap.lap < 1 ||
        !Number.isFinite(lap.distance) || lap.distance < 0 || !lap.currentLap) return;
    const x = lap.distance / length;
    if (x > 1) return;
    const previous = state.trace.at(-1);
    if (slot.inputs && now - this.lastTraceAt >= 95 &&
        (!previous || (x > previous.x && lap.currentLap > previous.elapsed))) {
      const { speed, throttle, brake, gear } = slot.inputs;
      state.peakSpeed = Math.max(speed, state.peakSpeed ?? 0);
      state.trace.push({ x, speed, throttle, brake, gear, elapsed: lap.currentLap });
      this.lastTraceAt = now;
      if (state.trace.length > 1600) state.trace.shift();
    }
    if (slot.motion && now - this.lastMapAt >= 140) {
      const last = state.map.at(-1);
      if (last && frame <= last[3]) return;
      const [worldX, worldZ] = slot.motion;
      if (!last || Math.hypot(worldX - last[0], worldZ - last[1]) > 2) {
        state.map.push([worldX, worldZ, x, frame]);
        if (state.map.length > 1800) state.map.shift();
      }
      this.lastMapAt = now;
    }
  }

  alert(text, priority = 1) {
    const now = Date.now();
    if (this.data.alerts.some((a) => a.text === text && now - a.at < 12000)) return;
    this.data.alerts.unshift({ id: ++this.alertId, text, priority, at: now });
    this.data.alerts.length = Math.min(this.data.alerts.length, 12);
  }

  ingest(packet) {
    const { id, uid, frame, player, value } = packet;
    const now = Date.now();
    if (uid !== this.uid) {
      if (this.retiredUids.has(uid)) return;
      if (this.uid !== undefined) this.retiredUids.add(this.uid);
      if (this.retiredUids.size > 32) this.retiredUids.delete(this.retiredUids.values().next().value);
      this.reset(uid);
    }
    if (this.minFrame !== null && frame < this.minFrame) return;
    if (frame < this.seen.get(id)) return;
    this.seen.set(id, frame);
    this.received.set(id, now);
    this.lastAt = now;
    this.revision++;
    const state = this.data;
    if (id === 1) {
      if (value.safety !== state.session.safety && (value.safety === 1 || value.safety === 2)) {
        this.alert(value.safety === 1 ? 'Safety car deployed.' : 'Virtual safety car.', 3);
      }
      state.session = { ...value, finished: state.session.finished };
    } else if (id === 2) {
      const me = value[player];
      const previousLap = state.car.lap;
      Object.assign(state.car, me);
      state.lastLap = me.lastLap || null;
      if (this.traceLap !== null && this.traceLap !== me.lap) {
        if (me.lap === this.traceLap + 1 && this.traceValid && state.trace.length > 30) {
          const lastDistance = state.trace.at(-1).x;
          const bestTraceTime = this.bestTraceTime ?? Infinity;
          if (state.trace[0].x < 0.05 && lastDistance > 0.95 && me.lastLap > 0 && me.lastLap < bestTraceTime) {
            this.bestTrace = state.trace;
            this.bestTraceTime = me.lastLap;
            this.bestTraceLap = this.traceLap;
          }
        }
        state.trace = [];
      }
      this.traceLap = me.lap;
      this.traceValid = !me.invalid;
      const entries = value.map((row, i) => ({
        ...row, me: i === player, name: this.names[i]?.name || (i === player ? 'Piloto' : 'Carro ' + (i + 1)),
      })).filter((row) => row.position > 0 && row.result >= 2).sort((a, b) => a.position - b.position);
      state.timing = entries;
      state.ahead = entries.find((row) => row.position === me.position - 1) ?? null;
      if (state.session.type === 'Qualificação' && me.drivingStatus === 1 && me.invalid && this.invalidLap !== me.lap) {
        this.invalidLap = me.lap;
        this.alert('Lap deleted. Reset for the next run.', 2);
      }
      if (state.session.type === 'Corrida' && state.session.idealPit && me.lap === state.session.idealPit &&
          me.pitStops === 0 && !this.pitWindowCall) {
        this.pitWindowCall = true;
        this.alert('Pit window is open. Check traffic before you box.', 1);
      }
      if (previousLap && me.lap > previousLap && me.lastLap && state.session.type !== 'Corrida') {
        this.alert('Last lap, ' + radioLapTime(me.lastLap) + '.', 1);
      }
    } else if (id === 3) {
      if (value.code === 'FLBK') {
        this.reset(uid);
        this.minFrame = frame;
        this.lastAt = now;
      }
      if (value.code === 'SEND') state.session = { ...state.session, finished: true };
      if (value.code === 'SSTA') state.session = { ...state.session, finished: false };
      if (value.code === 'RDFL') this.alert('Red flag.', 3);
      if (value.code === 'PENA' && value.data[2] === player) {
        const seconds = value.data[4];
        this.alert(seconds ? 'Time penalty, ' + seconds + ' seconds.' : 'Penalty received. Check the game message.', 3);
      }
      if (value.code === 'SCAR' && value.data[1] === 0) {
        if (value.data[0] === 1) this.alert('Safety car deployed.', 3);
        if (value.data[0] === 2) this.alert('Virtual safety car.', 3);
      }
    } else if (id === 4) {
      this.names = value;
      const vehicle = value[player];
      state.teamTheme = vehicle?.theme ?? null;
      if (vehicle?.number || vehicle?.theme || vehicle?.myTeam) {
        state.identity = {
          teamId: vehicle.teamId, number: vehicle.number || null, techLevel: vehicle.techLevel,
          team: vehicle.myTeam || vehicle.teamId === 104 ? 'My Team' : vehicle.theme?.name ?? null,
        };
      } else state.identity = null;
    } else if (id === 5) {
      if (value) {
        state.setup = value;
        state.setupRecordedAt = now;
      } else this.received.delete(id);
    } else if (id === 6) {
      Object.assign(state.car, value);
    } else if (id === 7 || id === 10) {
      Object.assign(state.car, value);
      if (id === 10 && value.wingDamage >= 25) {
        if (!this.wingWarning) this.alert('Front wing damage. Let me know how the balance feels.', 2);
        this.wingWarning = true;
      } else if (id === 10) {
        this.wingWarning = false;
      }
    } else if (id === 11) {
      state.best = value.best || null;
      state.history = value.laps;
    }
    if (id === 0 || id === 2 || id === 6) this.alignFrame(id, frame, player, value, now);
  }

  snapshot(now = Date.now()) {
    const age = this.lastAt ? now - this.lastAt : null;
    const live = age !== null && age < 2200;
    const quality = Object.fromEntries(Object.entries(streams).map(([key, [id, limit]]) =>
      [key, now - (this.received.get(id) ?? -Infinity) < limit]));
    const car = { ...this.data.car };
    for (const [key, fields] of Object.entries(liveFields)) {
      if (!quality[key]) fields.forEach((field) => delete car[field]);
    }
    const { session } = this.data;
    return {
      ...this.data, car, quality, timing: quality.timing ? this.data.timing : [],
      ahead: quality.timing ? this.data.ahead : null,
      setup: quality.setup && now - (this.data.setupRecordedAt ?? -Infinity) < streams.setup[1] ? this.data.setup : null,
      recordedSetup: this.data.setup ?? null,
      lastLap: quality.timing ? this.data.lastLap : null, mapCar: quality.motion ? this.data.mapCar : null,
      traceValid: this.traceValid,
      bestTrace: this.bestTrace ?? [], bestTraceLap: this.bestTraceLap,
      bestTraceTime: this.bestTraceTime, mode: 'live',
      connected: live, age, revision: this.revision, epoch: this.epoch,
      active: live && quality.session && (quality.timing || quality.inputs) && Boolean(session.type) &&
        !session.paused && !session.spectating && !session.finished,
    };
  }
}
