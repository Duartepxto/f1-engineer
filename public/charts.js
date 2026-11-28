const green = '#6af5c1';
const purple = '#9a8ee0';
const guide = '#26323d';
const label = '#9baabd';

function surface(canvas) {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const scale = window.devicePixelRatio || 1;
  if (canvas.width !== Math.round(width * scale) || canvas.height !== Math.round(height * scale)) {
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.font = '10px Plex, monospace';
  return { ctx, width, height };
}

function line(ctx, points) {
  ctx.beginPath();
  points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
}

export function drawTrace(canvas, state, channel, cursor) {
  const { ctx, width, height } = surface(canvas);
  if (!width || !height) return '';
  const left = 43;
  const top = 14;
  const bottom = height - 29;
  const right = width - 18;
  const max = channel === 'speed' ? 360 : 100;
  const km = state.session.trackLength / 1000;
  const length = right - left;
  const y = (n) => bottom - Math.max(0, Math.min(max, n)) / max * (bottom - top);
  const x = (n) => left + n * length;
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const value = max / 4 * i;
    const yPos = y(value);
    ctx.strokeStyle = guide;
    line(ctx, [[left, yPos], [right, yPos]]);
    ctx.stroke();
    ctx.textAlign = 'right';
    ctx.fillStyle = label;
    ctx.fillText(String(value), left - 8, yPos + 3);
  }
  for (let i = 0; i <= 6; i++) {
    const fraction = i / 6;
    ctx.strokeStyle = guide;
    line(ctx, [[x(fraction), top], [x(fraction), bottom]]);
    ctx.stroke();
    ctx.textAlign = i === 6 ? 'right' : 'center';
    ctx.fillStyle = label;
    const text = km ? (km * fraction).toFixed(1) + (i === 6 ? ' km' : '') : Math.round(fraction * 100) + '%';
    ctx.fillText(text, x(fraction), height - 8);
  }
  const plot = (series) => series.filter((p) => Number.isFinite(p[channel])).map((p) => [x(p.x), y(p[channel])]);
  const best = plot(state.bestTrace ?? []);
  const current = plot(state.trace);
  ctx.save();
  ctx.beginPath();
  ctx.rect(left, top, length, bottom - top + 1);
  ctx.clip();
  if (current.length > 1) {
    const gradient = ctx.createLinearGradient(0, top, 0, bottom);
    gradient.addColorStop(0, '#4ace9c3b');
    gradient.addColorStop(1, '#4ace9c05');
    ctx.fillStyle = gradient;
    line(ctx, current);
    ctx.lineTo(current.at(-1)[0], bottom);
    ctx.lineTo(current[0][0], bottom);
    ctx.fill();
  }
  if (best.length > 1) {
    ctx.strokeStyle = purple;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 4]);
    line(ctx, best);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (current.length > 1) {
    ctx.strokeStyle = green;
    ctx.lineWidth = 1.6;
    line(ctx, current);
    ctx.stroke();
  }
  let display = '';
  if (cursor !== null && state.trace.length) {
    const fraction = Math.max(0, Math.min(1, (cursor - left) / length));
    const nearest = state.trace.reduce((a, b) => Math.abs(a.x - fraction) <= Math.abs(b.x - fraction) ? a : b);
    if (Number.isFinite(nearest[channel])) {
      line(ctx, [[x(nearest.x), top], [x(nearest.x), bottom]]);
      ctx.strokeStyle = '#6af5c190';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x(nearest.x), y(nearest[channel]), 3.5, 0, Math.PI * 2);
      ctx.fillStyle = green;
      ctx.fill();
      display = Math.round(nearest[channel]) + (channel === 'speed' ? ' km/h' : '%');
    }
  }
  ctx.restore();
  return display;
}

export function drawMap(canvas, state) {
  const { ctx, width, height } = surface(canvas);
  if (!width || !height) return;
  ctx.fillStyle = '#27333e';
  for (let x = 8; x < width; x += 15) {
    for (let y = 11; y < height; y += 15) ctx.fillRect(x, y, 1, 1);
  }
  if (state.map.length < 2) return;
  const xValues = state.map.map((p) => p[0]);
  const yValues = state.map.map((p) => p[1]);
  const minX = Math.min(...xValues);
  const minY = Math.min(...yValues);
  const dx = Math.max(10, Math.max(...xValues) - minX);
  const dy = Math.max(10, Math.max(...yValues) - minY);
  const zoom = Math.min((width - 58) / dx, (height - 38) / dy);
  const points = state.map.map(([x, y]) => [(x - minX) * zoom + (width - dx * zoom) / 2, (y - minY) * zoom + (height - dy * zoom) / 2]);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  line(ctx, points);
  ctx.strokeStyle = '#304f48';
  ctx.lineWidth = 9;
  ctx.stroke();
  const boundaries = [0, Math.ceil(points.length / 3), Math.ceil(points.length * 2 / 3), points.length];
  if (state.mode === 'demo') {
    ['#6af5c1', '#73b8b3', '#839fed'].forEach((color, i) => {
      line(ctx, points.slice(Math.max(0, boundaries[i] - 1), boundaries[i + 1]));
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = color;
      ctx.stroke();
      const point = points[Math.floor((boundaries[i] + boundaries[i + 1] - 1) / 2)];
      ctx.fillStyle = color;
      ctx.fillText('S' + (i + 1), Math.min(width - 20, point[0] + 10), point[1] - 9);
    });
  } else {
    ctx.lineWidth = 2;
    ctx.strokeStyle = green;
    ctx.stroke();
  }
  const index = state.mode === 'demo'
    ? Math.min(points.length - 1, Math.floor(state.car.distance / state.session.trackLength * points.length))
    : points.length - 1;
  const [x, y] = points[index];
  ctx.beginPath();
  ctx.arc(x, y, 8, 0, Math.PI * 2);
  ctx.fillStyle = '#6af5c131';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y, 4.3, 0, Math.PI * 2);
  ctx.fillStyle = green;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#e0fff2';
  ctx.stroke();
}
