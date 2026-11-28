export const channels = [
  { key: 'speed', title: 'Velocidade', unit: 'km/h', min: 0, max: 360, divisions: 3, weight: 1.6 },
  { key: 'throttle', title: 'Acelerador', unit: '%', min: 0, max: 100, divisions: 2, weight: 1 },
  { key: 'brake', title: 'Travão', unit: '%', min: 0, max: 100, divisions: 2, weight: 1 },
  { key: 'gear', title: 'Mudança', unit: '', min: -1, max: 8, divisions: 3, weight: 0.8 },
  { key: 'delta', title: 'Δ estimado', unit: 's', divisions: 2, weight: 1 },
];

const referenceColor = '#80c9e0';
const grid = '#2b2b34';
const label = '#a9a9b5';
const pale = '#e5e5eb';
const currentColor = (canvas) => getComputedStyle(canvas).getPropertyValue('--trace-current').trim() || '#ff6b66';
const margins = { left: 77, right: 14, top: 20, bottom: 23 };
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function surface(canvas) {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const scale = window.devicePixelRatio || 1;
  if (!width || !height) return null;
  if (canvas.width !== Math.round(width * scale) || canvas.height !== Math.round(height * scale)) {
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.font = '9px Plex, monospace';
  return { ctx, width, height };
}

function line(ctx, points) {
  ctx.beginPath();
  points.forEach(([x, y], i) => { if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
}

function neighbouring(a, b) {
  const elapsed = b.elapsed - a.elapsed;
  return b.x > a.x && b.x - a.x <= 0.012 && Number.isFinite(elapsed) && elapsed > 0 && elapsed <= 500;
}

export function sampleAt(series, x, key) {
  if (!series.length || !Number.isFinite(x) || x < series[0].x || x > series.at(-1).x) return null;
  let lo = 0;
  let hi = series.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (series[mid].x <= x) lo = mid;
    else hi = mid;
  }
  const a = series[lo];
  const b = series[hi];
  if (x === a.x) return Number.isFinite(a[key]) ? a[key] : null;
  if (x === b.x) return Number.isFinite(b[key]) ? b[key] : null;
  if (!Number.isFinite(a[key]) || !Number.isFinite(b[key]) || !neighbouring(a, b)) return null;
  if (key === 'gear') return a[key];
  return a[key] + (b[key] - a[key]) * (x - a.x) / (b.x - a.x);
}

export function sectors(state) {
  const length = state.session.trackLength;
  const [s2, s3] = state.session.sectors ?? [];
  return length > 0 && s2 > 0 && s3 > s2 && s3 < length ? [0, s2 / length, s3 / length, 1] : [0, 1];
}

export function pointerDistance(canvas, pixel, range) {
  const fraction = clamp((pixel - margins.left) / (canvas.clientWidth - margins.left - margins.right), 0, 1);
  return range[0] + fraction * (range[1] - range[0]);
}

function traceLine(ctx, series, key, px, py, stepped) {
  ctx.beginPath();
  let previous = null;
  for (const point of series) {
    const value = point[key];
    if (!Number.isFinite(value)) {
      previous = null;
      continue;
    }
    const x = px(point.x);
    const y = py(value);
    if (!previous || !neighbouring(previous, point)) ctx.moveTo(x, y);
    else {
      if (stepped) ctx.lineTo(x, py(previous[key]));
      ctx.lineTo(x, y);
    }
    previous = point;
  }
  ctx.stroke();
}

export function drawTrace(canvas, state, { cursor, range, visible }) {
  const surfaceInfo = surface(canvas);
  if (!surfaceInfo) return;
  const { ctx, width, height } = surfaceInfo;
  const primary = currentColor(canvas);
  const teamTheme = document.documentElement.dataset.accent === 'team';
  const left = margins.left;
  const right = width - margins.right;
  const top = margins.top;
  const bottom = height - margins.bottom;
  const px = (x) => left + (x - range[0]) / (range[1] - range[0]) * (right - left);
  const current = state.trace;
  const reference = state.bestTrace ?? [];
  const displayed = channels.filter((item) => visible.has(item.key));
  if (!displayed.length) return;
  const delta = state.traceValid !== false && displayed.some((item) => item.key === 'delta') ? current.map(({ x, elapsed }) => {
    const base = sampleAt(reference, x, 'elapsed');
    return { x, elapsed, delta: Number.isFinite(base) && Number.isFinite(elapsed) ? (elapsed - base) / 1000 : null };
  }) : [];
  const extent = Math.max(0.25, ...delta.filter((point) => point.x >= range[0] && point.x <= range[1])
    .map((point) => Math.abs(point.delta ?? 0)));
  const scale = Math.ceil(extent * 4) / 4;
  const boundaries = sectors(state);
  const totalWeight = displayed.reduce((sum, channel) => sum + channel.weight, 0);
  const visibleCursor = Number.isFinite(cursor) && cursor >= range[0] && cursor <= range[1];
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#1b1b21';
  ctx.fillRect(left, 0, right - left, top);
  if (boundaries.length > 2) {
    boundaries.slice(0, -1).forEach((start, i) => {
      const a = Math.max(start, range[0]);
      const b = Math.min(boundaries[i + 1], range[1]);
      if (b <= a) return;
      ctx.fillStyle = i % 2 === 0 ? '#23232a' : '#1b1b21';
      ctx.fillRect(px(a), 0, px(b) - px(a), top);
      ctx.fillStyle = pale;
      ctx.fillText('S' + (i + 1), (px(a) + px(b)) / 2, top / 2);
    });
  }
  let yTop = top;
  for (const [index, channel] of displayed.entries()) {
    const h = (bottom - top) * channel.weight / totalWeight;
    const yBottom = yTop + h;
    const min = channel.key === 'delta' ? -scale : channel.min;
    const max = channel.key === 'delta' ? scale : channel.max;
    const py = (value) => yBottom - 4 - (value - min) / (max - min) * (h - 8);
    ctx.fillStyle = index % 2 ? '#141419' : '#101015';
    ctx.fillRect(left, yTop, right - left, h);
    ctx.fillStyle = '#19191f';
    ctx.fillRect(0, yTop, left, h);
    ctx.textAlign = 'left';
    ctx.fillStyle = pale;
    ctx.font = '9px Inter, sans-serif';
    ctx.fillText(channel.title, 7, yTop + h / 2 - (channel.unit ? 5 : 0));
    if (channel.unit) {
      ctx.font = '8px Plex, monospace';
      ctx.fillStyle = label;
      ctx.fillText(channel.unit, 7, yTop + h / 2 + 7);
    }
    ctx.font = '8px Plex, monospace';
    ctx.textAlign = 'right';
    ctx.lineWidth = 1;
    for (let i = 0; i <= channel.divisions; i++) {
      const value = min + (max - min) * i / channel.divisions;
      const y = py(value);
      ctx.fillStyle = label;
      ctx.fillText(channel.key === 'delta' ? Number(value.toFixed(2)).toString() : String(value), left - 5, clamp(y, yTop + 5, yBottom - 5));
      ctx.strokeStyle = value === 0 && channel.key === 'delta' ? '#69757a' : grid;
      line(ctx, [[left, y], [right, y]]);
      ctx.stroke();
    }
    const ticks = width < 480 ? 4 : 8;
    for (let tick = 0; tick <= ticks; tick++) {
      const x = left + (right - left) * tick / ticks;
      ctx.strokeStyle = grid;
      line(ctx, [[x, yTop], [x, yBottom]]);
      ctx.stroke();
    }
    ctx.strokeStyle = '#494953';
    for (const cut of boundaries.slice(1, -1)) {
      if (cut <= range[0] || cut >= range[1]) continue;
      ctx.setLineDash([3, 3]);
      line(ctx, [[px(cut), yTop], [px(cut), yBottom]]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, yTop, right - left, h);
    ctx.clip();
    if (channel.key !== 'delta') {
      ctx.strokeStyle = referenceColor;
      ctx.lineWidth = 1.05;
      if (teamTheme) ctx.setLineDash([4, 2]);
      traceLine(ctx, reference, channel.key, px, py, channel.key === 'gear');
      ctx.setLineDash([]);
    }
    ctx.strokeStyle = primary;
    ctx.lineWidth = 1.45;
    traceLine(ctx, channel.key === 'delta' ? delta : current, channel.key, px, py, channel.key === 'gear');
    if (visibleCursor) {
      const x = px(cursor);
      ctx.strokeStyle = '#f6f4dfcc';
      ctx.lineWidth = 1;
      line(ctx, [[x, yTop], [x, yBottom]]);
      ctx.stroke();
      const point = sampleAt(channel.key === 'delta' ? delta : current, cursor, channel.key);
      if (Number.isFinite(point)) {
        ctx.fillStyle = primary;
        ctx.fillRect(x - 2, py(point) - 2, 4, 4);
      }
    }
    ctx.restore();
    ctx.strokeStyle = '#42424b';
    ctx.lineWidth = 1;
    line(ctx, [[0, yBottom], [right, yBottom]]);
    ctx.stroke();
    yTop = yBottom;
  }
  const ticks = width < 480 ? 4 : 8;
  ctx.fillStyle = label;
  ctx.textAlign = 'center';
  for (let i = 0; i <= ticks; i++) {
    const x = range[0] + (range[1] - range[0]) * i / ticks;
    const km = state.session.trackLength ? (x * state.session.trackLength / 1000).toFixed(2) : Math.round(x * 100) + '%';
    ctx.fillText(km, Math.min(right - 3, px(x)), bottom + 11);
  }
}

function mapPoint(points, fraction, maxGap) {
  if (!Number.isFinite(fraction)) return null;
  for (let i = points.length - 1; i > 0; i--) {
    const a = points[i - 1];
    const b = points[i];
    if (a[2] > fraction || b[2] < fraction || b[2] - a[2] > maxGap) continue;
    const ratio = b[2] === a[2] ? 0 : (fraction - a[2]) / (b[2] - a[2]);
    return [a[0] + (b[0] - a[0]) * ratio, a[1] + (b[1] - a[1]) * ratio];
  }
  return null;
}

export function drawMap(canvas, state, cursor, progress) {
  const surfaceInfo = surface(canvas);
  if (!surfaceInfo || state.map.length < 2) return;
  const { ctx, width, height } = surfaceInfo;
  const map = state.map;
  const maxGap = state.mode === 'demo' ? 0.12 : 0.025;
  const xs = map.map((point) => point[0]);
  const ys = map.map((point) => point[1]);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const dx = Math.max(1, Math.max(...xs) - minX);
  const dy = Math.max(1, Math.max(...ys) - minY);
  const zoom = Math.min((width - 40) / dx, (height - 34) / dy);
  const scale = ([x, y]) => [(x - minX) * zoom + (width - dx * zoom) / 2, (y - minY) * zoom + (height - dy * zoom) / 2];
  ctx.strokeStyle = '#929da5';
  ctx.lineWidth = 2.3;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  map.forEach((point, i) => {
    const xy = scale(point);
    if (!i || Math.abs(point[2] - map[i - 1][2]) > maxGap) ctx.moveTo(...xy);
    else ctx.lineTo(...xy);
  });
  ctx.stroke();
  const cuts = sectors(state);
  cuts.slice(0, -1).forEach((from, i) => {
    const point = mapPoint(map, (from + cuts[i + 1]) / 2, maxGap);
    if (!point || cuts.length < 3) return;
    const [x, y] = scale(point);
    ctx.fillStyle = label;
    ctx.fillText('S' + (i + 1), clamp(x + 6, 0, width - 15), clamp(y - 7, 10, height - 4));
  });
  const cursorPoint = mapPoint(map, cursor, maxGap);
  if (cursorPoint) {
    const [x, y] = scale(cursorPoint);
    ctx.strokeStyle = referenceColor;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x - 4.5, y - 4.5, 9, 9);
  }
  const car = state.mode === 'demo' ? mapPoint(map, progress, maxGap) : state.mapCar;
  if (car) {
    const [x, y] = scale(car);
    ctx.beginPath();
    ctx.arc(x, y, 3.4, 0, Math.PI * 2);
    ctx.fillStyle = currentColor(canvas);
    ctx.fill();
  }
}
