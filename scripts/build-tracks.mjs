// Gera src/server/tracks/tracks.json a partir de bacinger/f1-circuits (licença MIT).
// Uso: node scripts/build-tracks.mjs [ficheiro.geojson]
import { readFileSync, writeFileSync } from 'node:fs';
import config from './tracks.config.mjs';

const SOURCE = 'https://raw.githubusercontent.com/bacinger/f1-circuits/fda4a2f74728fa033c81ba8d3b628966a4a095d2/f1-circuits.geojson';
const STEP = 10;
const REVERSED = { 7: 39, 17: 40, 26: 41 };

const text = process.argv[2] ? readFileSync(process.argv[2], 'utf8') : await (await fetch(SOURCE)).text();
const features = JSON.parse(text).features;

/** Longitude/latitude → metros, com o norte para cima (y cresce para baixo, como no SVG). */
function toMetres(coords) {
  const c = coords.map(([x, y]) => [x, y]);
  const first = c[0], last = c.at(-1);
  if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 1e-7) c.pop();
  const lat = (c.reduce((s, p) => s + p[1], 0) / c.length) * Math.PI / 180;
  return c.map(([x, y]) => [x * 111320 * Math.cos(lat), -y * 110574]);
}

/** Catmull-Rom centrípeta fechada: passa em todos os pontos sem criar laços. */
function smooth(p, m = 16) {
  const n = p.length, out = [];
  const gap = (u, v) => Math.sqrt(Math.hypot(u[0] - v[0], u[1] - v[1])) || 1e-3;
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [p[(i + n - 1) % n], p[i], p[(i + 1) % n], p[(i + 2) % n]];
    const t1 = gap(a, b), t2 = t1 + gap(b, c), t3 = t2 + gap(c, d);
    for (let s = 0; s < m; s++) {
      const t = t1 + ((t2 - t1) * s) / m;
      const mix = (u, v, x, y) => [0, 1].map((k) => ((y - t) * u[k] + (t - x) * v[k]) / (y - x));
      const a1 = mix(a, b, 0, t1), a2 = mix(b, c, t1, t2), a3 = mix(c, d, t2, t3);
      out.push(mix(mix(a1, a2, 0, t2), mix(a2, a3, t1, t3), t1, t2));
    }
  }
  return out;
}

function resample(p, n, start = 0) {
  const q = [...p, p[0]], L = [0];
  for (let i = 1; i < q.length; i++) L.push(L[i - 1] + Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]));
  const total = L.at(-1), out = [];
  for (let k = 0; k < n; k++) {
    const s = (total * (k / n + start)) % total;
    let j = 0; while (L[j + 1] < s) j++;
    const f = (s - L[j]) / (L[j + 1] - L[j] || 1);
    out.push([q[j][0] + (q[j + 1][0] - q[j][0]) * f, q[j][1] + (q[j + 1][1] - q[j][1]) * f]);
  }
  return { pts: out, total };
}

/** Vértices: máximos locais da curvatura, em fração da volta. */
function apexes(pts) {
  const n = pts.length;
  const head = pts.map((q, i) => { const r = pts[(i + 1) % n]; return Math.atan2(r[1] - q[1], r[0] - q[0]); });
  let k = head.map((v, i) => { let d = head[(i + 1) % n] - v; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; });
  for (let r = 0; r < 3; r++) k = k.map((_, i) => [-1, 0, 1].reduce((s, z) => s + k[(i + z + n) % n], 0) / 3);
  const out = [];
  for (let i = 0; i < n; i++) {
    const v = Math.abs(k[i]);
    if (v > 0.008 && [-2, -1, 1, 2].every((z) => k[(i + z + n) % n] * Math.sign(k[i]) <= v)) out.push(i / n);
  }
  return out;
}

const tracks = {};
for (const c of config) {
  const f = features.find((x) => x.properties.id === c.src);
  const raw = toMetres(f.geometry.coordinates);
  if (c.reversed) raw.reverse();
  const curve = smooth(raw);
  const n = Math.round(resample(curve, 2).total / STEP);
  const { pts } = resample(curve, n, c.start);
  const cx = pts.reduce((s, p) => s + p[0], 0) / n, cy = pts.reduce((s, p) => s + p[1], 0) / n;
  const points = pts.map((p) => [+(p[0] - cx).toFixed(1), +(p[1] - cy).toFixed(1)]);
  const peaks = apexes(points);
  let last = 0;
  const corners = c.turns.map((pct, i) => {
    const near = peaks.filter((x) => x > last + 0.002 && Math.abs(x * 100 - pct) < 1.3).sort((a, b) => Math.abs(a * 100 - pct) - Math.abs(b * 100 - pct))[0];
    last = +(near ?? Math.max(last + 0.004, pct / 100)).toFixed(4);
    return { n: i + 1, f: last, ...(c.names[i + 1] ? { name: c.names[i + 1] } : {}) };
  });
  tracks[c.id] = { sectors: c.sectors, corners, points };
  const rev = REVERSED[c.id];
  if (rev) tracks[rev] = { sectors: null, corners: [], points: [points[0], ...points.slice(1).reverse()] };
}
const body = Object.entries(tracks).map(([id, t]) => `"${id}":${JSON.stringify(t)}`).join(',\n');
writeFileSync(new URL('../src/server/tracks/tracks.json', import.meta.url), `{\n${body}\n}\n`);
console.log(`${Object.keys(tracks).length} pistas`);
