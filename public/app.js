import { channels, drawMap, drawTrace, pointerDistance, sampleAt, sectors } from './charts.js';
import { Radio, recorder, voice } from './audio.js';

const $ = (id) => document.getElementById(id);
const show = (id, value) => { $(id).textContent = value; };
const radio = new Radio();
const miles = (ms) => ms > 0 ? '+' + (ms / 1000).toFixed(3) : '—';
const lapTime = (ms) => ms > 0 ? Math.floor(ms / 60000) + ':' + (ms % 60000 / 1000).toFixed(3).padStart(6, '0') : '—';
const number = (value, digits = 0) => Number.isFinite(value) ? value.toFixed(digits) : '—';
const icon = (element, name) => { element.style.setProperty('--icon', 'url("/icons/' + name + '.svg")'); };
document.querySelectorAll('[data-icon]').forEach((el) => icon(el, el.dataset.icon));

let mode = localStorage.getItem('f1-source') === 'live' ? 'live' : 'demo';
let state;
let config = {};
let generation = 0;
let cursor = null;
let pinned = false;
let range = [0, 1];
let progress = null;
let historyKey = '';
let radioMessages = [];
let heard = new Set();
let radioKey;
let timingKey = '';
let radioMarkupKey = '';
let recordingGeneration = null;
let recordingSession = null;
let asking = false;
let capturing = false;
let finishRecording = null;
let stopTimer;

const moduleDefinitions = [
  { key: 'track', selector: '.track-panel', title: 'Mapa de pista', slot: 'left' },
  { key: 'laps', selector: '.laps-panel', title: 'Histórico de voltas', slot: 'left' },
  { key: 'readout', selector: '.inspector', title: 'Leitura no cursor', slot: 'right' },
  { key: 'car', selector: '.car-panel', title: 'Carro ao vivo', slot: 'right' },
  { key: 'timing', selector: '.timing-panel', title: 'Classificação', slot: 'bottom' },
  { key: 'radio', selector: '.radio-panel', title: 'Rádio de corrida', slot: 'bottom' },
];
const slots = { left: '.workspace-left', right: '.workspace-right', bottom: '.secondary-grid' };
const slotNames = { left: 'Esquerda', right: 'Direita', bottom: 'Inferior' };
const layoutKey = 'f1-layout-v2';
const defaultLayout = () => ({
  modules: moduleDefinitions.map(({ key, slot }) => ({ key, slot, enabled: true })),
  channels: channels.map(({ key }) => key),
});

function loadLayout() {
  try {
    const saved = JSON.parse(localStorage.getItem(layoutKey));
    if (!saved || !Array.isArray(saved.modules) || !Array.isArray(saved.channels)) return defaultLayout();
    const allowed = defaultLayout();
    const savedModules = allowed.modules.map((original) => {
      const item = saved.modules.find((candidate) => candidate?.key === original.key);
      const slot = Object.hasOwn(slots, item?.slot) ? item.slot : original.slot;
      return { key: original.key, slot, enabled: item?.enabled !== false };
    });
    const order = saved.modules.map((item) => item?.key);
    const rank = (key) => order.includes(key) ? order.indexOf(key) : order.length;
    const sorted = savedModules.sort((a, b) => rank(a.key) - rank(b.key));
    const savedChannels = allowed.channels.filter((key) => saved.channels.includes(key));
    return { modules: sorted, channels: savedChannels.length ? savedChannels : allowed.channels };
  } catch {
    return defaultLayout();
  }
}
let layout = loadLayout();

function applyLayout() {
  for (const item of layout.modules) {
    const definition = moduleDefinitions.find((candidate) => candidate.key === item.key);
    const panel = document.querySelector(definition.selector);
    panel.hidden = !item.enabled;
    document.querySelector(slots[item.slot]).append(panel);
    if (['timing', 'radio'].includes(item.key)) {
      const id = item.key === 'timing' ? 'tempos' : 'radio';
      document.querySelector('[data-nav][href="#' + id + '"]').hidden = !item.enabled;
    }
  }
  localStorage.setItem(layoutKey, JSON.stringify(layout));
  draw();
}

function layoutControls() {
  const rows = layout.modules.map((item) => {
    const definition = moduleDefinitions.find((candidate) => candidate.key === item.key);
    const row = document.createElement('div');
    row.className = 'module-row';
    const label = document.createElement('label');
    const check = document.createElement('input');
    check.type = 'checkbox';
    check.checked = item.enabled;
    check.addEventListener('change', () => { item.enabled = check.checked; applyLayout(); });
    label.append(check, definition.title);
    const position = document.createElement('select');
    position.setAttribute('aria-label', 'Posição de ' + definition.title);
    for (const [slot, name] of Object.entries(slotNames)) position.add(new Option(name, slot));
    position.value = item.slot;
    position.addEventListener('change', () => {
      item.slot = position.value;
      applyLayout();
      layoutControls();
      $('moduleControls').querySelector('[data-key="' + item.key + '"] select')?.focus();
    });
    const earlier = document.createElement('button');
    const siblings = layout.modules.filter((candidate) => candidate.slot === item.slot);
    const siblingIndex = siblings.indexOf(item);
    earlier.type = 'button';
    earlier.className = 'icon-button';
    earlier.setAttribute('aria-label', 'Subir ' + definition.title);
    earlier.disabled = siblingIndex < 1;
    const arrow = document.createElement('i');
    arrow.className = 'icon';
    icon(arrow, 'arrow-up');
    earlier.append(arrow);
    earlier.addEventListener('click', () => {
      const from = layout.modules.indexOf(item);
      const to = layout.modules.indexOf(siblings[siblingIndex - 1]);
      [layout.modules[from], layout.modules[to]] = [layout.modules[to], layout.modules[from]];
      applyLayout();
      layoutControls();
      const updated = $('moduleControls').querySelector('[data-key="' + item.key + '"]');
      (updated.querySelector('button:not(:disabled)') ?? updated.querySelector('select')).focus();
    });
    row.dataset.key = item.key;
    row.append(label, position, earlier);
    return row;
  });
  $('moduleControls').replaceChildren(...rows);
  const toggles = channels.map(({ key, title }) => {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = layout.channels.includes(key);
    input.disabled = input.checked && layout.channels.length === 1;
    input.dataset.channel = key;
    label.append(input, title);
    input.addEventListener('change', () => {
      layout.channels = input.checked ? [...layout.channels, key] : layout.channels.filter((entry) => entry !== key);
      applyLayout();
      layoutControls();
      $('channelControls').querySelector('[data-channel="' + key + '"]')?.focus();
    });
    return label;
  });
  $('channelControls').replaceChildren(...toggles);
}

$('layoutOpen').addEventListener('click', () => { layoutControls(); $('layout').showModal(); });
$('layoutReset').addEventListener('click', () => { layout = defaultLayout(); applyLayout(); layoutControls(); });

function metric(id, value, suffix) {
  const target = $(id);
  target.textContent = value;
  if (suffix && value !== '—') {
    const small = document.createElement('small');
    small.textContent = suffix;
    target.append(' ', small);
  }
}

function makeTyres() {
  for (const side of ['FRENTE E', 'FRENTE D', 'TRÁS E', 'TRÁS D']) {
    const box = document.createElement('div');
    box.className = 'tyre';
    const name = document.createElement('span');
    name.textContent = side;
    const temp = document.createElement('strong');
    const wear = document.createElement('small');
    const meter = document.createElement('div');
    meter.className = 'meter';
    meter.append(document.createElement('i'));
    box.append(name, temp, wear, meter);
    $('tyres').append(box);
  }
}

function renderTyres(car) {
  const compound = $('compound');
  const short = { Macio: 'S', Médio: 'M', Duro: 'H', Intermédio: 'I', Chuva: 'W' };
  const colors = { Macio: 'var(--danger)', Médio: 'var(--amber)', Duro: 'var(--text)', Intermédio: 'var(--accent)', Chuva: '#90b7ff' };
  compound.firstElementChild.textContent = short[car.compound] ?? '—';
  compound.lastElementChild.textContent = car.compound?.toUpperCase() ?? 'COMPOSTO';
  compound.style.color = colors[car.compound] ?? 'var(--dim)';
  Array.from($('tyres').children).forEach((box, i) => {
    const temp = car.temp?.[i];
    const wear = car.wear?.[i];
    box.children[1].textContent = Number.isFinite(temp) ? temp + ' °C' : '—';
    box.children[2].textContent = Number.isFinite(wear) ? wear + '% desgaste' : 'Desgaste —';
    box.children[3].firstElementChild.style.width = (wear ?? 0) + '%';
  });
}

function renderTiming(rows) {
  const key = JSON.stringify(rows.map(({ position, name, leaderGap, lastLap, me }) => [position, name, leaderGap, lastLap, me]));
  if (key === timingKey) return;
  timingKey = key;
  $('timingEmpty').hidden = Boolean(rows.length);
  show('driverCount', rows.length + (rows.length === 1 ? ' PILOTO' : ' PILOTOS'));
  const lines = rows.map((driver) => {
    const tr = document.createElement('tr');
    if (driver.me) tr.className = 'me';
    const pos = tr.insertCell();
    pos.textContent = String(driver.position).padStart(2, '0');
    const pilot = tr.insertCell();
    pilot.className = 'driver-cell';
    const display = document.createElement('span');
    const marker = document.createElement('i');
    if (driver.color) marker.style.setProperty('--team', driver.color);
    display.append(marker, driver.name);
    pilot.append(display);
    tr.insertCell().textContent = miles(driver.leaderGap);
    tr.insertCell().textContent = lapTime(driver.lastLap);
    return tr;
  });
  $('timing').replaceChildren(...lines);
}

function renderRadio() {
  const alerts = (state?.connected ? state.alerts : []).map((m) => ({
    ...m, kind: 'engineer', label: m.priority >= 3 ? 'PRIORIDADE' : 'ENGENHEIRO',
  }));
  const lines = [...alerts, ...radioMessages].sort((a, b) => b.at - a.at).slice(0, 20);
  const key = JSON.stringify(lines);
  if (key === radioMarkupKey) return;
  radioMarkupKey = key;
  const entries = lines.map((message) => {
    const row = document.createElement('article');
    row.className = 'radio-message';
    row.dataset.priority = message.priority;
    row.dataset.kind = message.kind;
    const head = document.createElement('header');
    const when = document.createElement('time');
    const date = new Date(message.at);
    when.dateTime = date.toISOString();
    when.textContent = date.toLocaleTimeString('pt-PT');
    head.append(message.label, when);
    const p = document.createElement('p');
    p.lang = 'en';
    p.textContent = message.text;
    row.append(head, p);
    return row;
  });
  if (!entries.length) {
    const p = document.createElement('p');
    p.className = 'radio-empty';
    p.textContent = 'Canal livre. Podes perguntar ao engenheiro.';
    entries.push(p);
  }
  $('radioLog').replaceChildren(...entries);
  $('radioLog').scrollTop = 0;
}

function renderHistory(laps, best) {
  const key = JSON.stringify([laps, best]);
  if (key === historyKey) return;
  historyKey = key;
  show('lapCount', laps.length ? laps.length + ' voltas' : '');
  $('historyEmpty').hidden = Boolean(laps.length);
  $('lapHistory').replaceChildren(...laps.slice().reverse().map((lap) => {
    const tr = document.createElement('tr');
    if (!lap.valid) tr.className = 'invalid';
    else if (lap.time === best) tr.className = 'personal';
    tr.insertCell().textContent = String(lap.lap).padStart(2, '0');
    tr.insertCell().textContent = lapTime(lap.time);
    tr.insertCell().textContent = lap.valid && best ? '+' + ((lap.time - best) / 1000).toFixed(3) : '—';
    return tr;
  }));
}

function renderInspection(data, at) {
  const trackLength = data.session.trackLength;
  const distance = Number.isFinite(at) && trackLength ? (at * trackLength / 1000).toFixed(3) + ' km' : '—';
  const bounds = sectors(data);
  const sector = bounds.slice(0, -1).filter((bound) => Number.isFinite(at) && at >= bound).length;
  show('inspectDistance', distance);
  show('inspectSector', bounds.length === 4 && sector ? 'Setor ' + sector : 'Setor —');
  show('plotValue', distance === '—' ? '' : distance + (pinned ? ' · FIXO' : ''));
  $('follow').setAttribute('aria-pressed', String(!pinned));
  const cur = sampleAt(data.trace, at, 'elapsed');
  const ref = sampleAt(data.bestTrace ?? [], at, 'elapsed');
  const delta = Number.isFinite(cur) && Number.isFinite(ref) ? (cur - ref) / 1000 : null;
  show('inspectDelta', delta === null ? '—' : (delta >= 0 ? '+' : '−') + Math.abs(delta).toFixed(3) + ' s');
  $('inspectDelta').dataset.direction = delta === null || delta === 0 ? '' : delta > 0 ? 'loss' : 'gain';
  const rows = channels.filter(({ key }) => key !== 'delta' && layout.channels.includes(key)).map(({ key, title, unit }) => {
    const row = document.createElement('tr');
    row.insertCell().textContent = title;
    for (const series of [data.trace, data.bestTrace ?? []]) {
      const value = sampleAt(series, at, key);
      row.insertCell().textContent = Number.isFinite(value) ? String(Math.round(value)) + (unit ? ' ' + unit : '') : '—';
    }
    return row;
  });
  $('channelReadout').replaceChildren(...rows);
}

function draw() {
  if (!state) return;
  const data = state.connected ? state : { ...state, session: {}, trace: [], bestTrace: [], map: [], mapCar: null };
  const { distance } = data.car;
  progress = Number.isFinite(distance) && distance >= 0 && data.session.trackLength
    ? Math.min(1, distance / data.session.trackLength) : null;
  const at = cursor ?? (data.mode === 'demo' ? progress : data.trace.at(-1)?.x ?? progress);
  drawTrace($('trace'), data, { cursor: at, range, visible: new Set(layout.channels) });
  drawMap($('map'), data, at, progress);
  renderInspection(data, at);
  $('traceEmpty').hidden = data.trace.length >= 2;
  $('mapEmpty').hidden = data.map.length >= 2;
  $('zoomOut').disabled = range[1] - range[0] >= 0.999;
  $('zoomReset').disabled = $('zoomOut').disabled;
  $('zoomIn').disabled = range[1] - range[0] <= 0.075;
}

function render(data) {
  const key = data.mode + ':' + data.epoch;
  if (key !== radioKey) {
    radioKey = key;
    radioMessages = [];
    heard = new Set();
    radio.clear();
    cursor = null;
    pinned = false;
    range = [0, 1];
  }
  if (!data.active) radio.clear();
  const newAlerts = data.alerts.filter((a) => !heard.has(a.id)).sort((a, b) => b.priority - a.priority || a.id - b.id);
  for (const alert of newAlerts) {
    heard.add(alert.id);
    if (data.active && Date.now() - alert.at < 6500) radio.say(alert.text, alert.priority);
  }
  if (heard.size > 100) heard = new Set(data.alerts.map((a) => a.id));
  state = data;
  const { session } = data;
  const car = data.connected ? data.car : {};
  const activeSession = data.connected && Boolean(session.type);
  const waiting = mode === 'live' && !data.active;
  $('connection').dataset.state = waiting ? 'waiting' : 'ready';
  $('connection').lastElementChild.textContent = mode === 'demo' ? 'SIMULAÇÃO ATIVA'
    : (data.active ? 'UDP AO VIVO' : (data.connected ? 'UDP EM ESPERA' : 'SEM SINAL UDP'));
  $('notice').hidden = !waiting;
  if (waiting) {
    show('notice', data.udpError || (data.unsupported
      ? 'Formato UDP ' + data.unsupported + ' recebido. Seleciona 2025 nas definições do jogo.'
      : (data.connected ? 'Sessão em pausa, terminada ou em modo espectador.' :
        'À espera de dados do F1 25 em 127.0.0.1:' + (data.udpPort ?? 20777) + '.')));
  }
  show('circuit', activeSession ? session.track : 'À espera do jogo');
  show('sessionKind', activeSession ? session.type : 'Sessão —');
  show('sessionEnvironment', activeSession && Number.isFinite(session.trackTemp) ? 'Pista ' + session.trackTemp + ' °C' : 'Pista —');
  show('position', car.position > 0 ? 'P' + car.position : '—');
  metric('lap', car.lap > 0 ? String(car.lap) : '—', activeSession && session.totalLaps > 0 ? '/ ' + session.totalLaps : '');
  show('best', lapTime(data.connected ? data.best : 0));
  show('last', lapTime(data.connected ? data.lastLap : 0));
  metric('gap', miles(car.gap), 's');
  $('gap').title = data.connected && data.ahead ? data.ahead.name : '';
  metric('speed', number(car.speed), 'km/h');
  const gear = Number.isFinite(car.gear) ? (car.gear > 0 ? car.gear + '.ª relação' : (car.gear === 0 ? 'Neutro' : 'Marcha-atrás')) : 'Relação —';
  show('speedFoot', gear + (typeof car.drs === 'boolean' ? ' · DRS ' + (car.drs ? 'aberto' : 'fechado') : ''));
  show('trackName', activeSession ? session.track : 'Circuito —');
  show('trackSize', activeSession && session.trackLength ? (session.trackLength / 1000).toFixed(3) + ' KM' : '— KM');
  const flag = $('flag');
  const red = data.connected && data.alerts.some((a) => a.text === 'Red flag.' && Date.now() - a.at < 12000);
  const caution = activeSession && [1, 2].includes(session.safety);
  flag.dataset.state = !activeSession ? 'idle' : red ? 'red' : caution ? 'caution' : 'green';
  flag.lastChild.textContent = !activeSession ? 'SEM DADOS' : red ? 'BANDEIRA VERMELHA' : caution
    ? (session.safety === 2 ? 'SAFETY CAR VIRTUAL' : 'SAFETY CAR') : 'PISTA LIVRE';
  show('mapStatus', mode === 'demo' ? 'Simulado' : 'UDP');
  show('currentTraceName', data.mode === 'demo' ? 'Volta 12 · simulada' : car.lap ? 'Volta ' + car.lap : 'Volta atual');
  show('referenceTraceName', data.connected && data.bestTraceLap
    ? 'Ref. V' + String(data.bestTraceLap).padStart(2, '0') + ' · ' + lapTime(data.bestTraceTime)
    : 'Sem referência');
  renderTiming(data.connected ? data.timing : []);
  renderHistory(data.connected ? data.history : [], data.best);
  renderTyres(car);
  show('fuel', Number.isFinite(car.fuel) ? number(car.fuel, 1) + ' kg' : '—');
  show('fuelLaps', Number.isFinite(car.fuelLaps) ? number(car.fuelLaps, 1) + ' voltas estimadas' : 'Estimativa —');
  show('ers', Number.isFinite(car.ers) ? car.ers + '%' : '—');
  $('ersFill').style.width = (car.ers ?? 0) + '%';
  show('footerSource', mode === 'demo' ? 'Dados simulados' : 'F1 25 · UDP ' + (data.udpPort ?? 20777));
  if (mode === 'live') {
    show('footerLink', data.connected && data.age !== null ? 'Último pacote · ' + data.age + ' ms' : 'Rádio local · EN-GB');
  } else {
    show('footerLink', 'Rádio local · EN-GB');
  }
  renderRadio();
  draw();
}

async function request(route, payload) {
  const options = payload instanceof ArrayBuffer
    ? { method: 'POST', body: payload, headers: { 'Content-Type': 'audio/wav' } }
    : payload === undefined ? {} : { method: 'POST', body: JSON.stringify(payload), headers: { 'Content-Type': 'application/json' } };
  const response = await fetch(route, { ...options, cache: 'no-store', signal: AbortSignal.timeout(23000) });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? 'Falha de ligação.');
  return data;
}

async function refresh() {
  const which = generation;
  try {
    const next = await request('/api/state?mode=' + mode);
    if (which === generation) render(next);
  } catch {
    if (which === generation) {
      radio.clear();
      $('notice').hidden = false;
      show('notice', 'O serviço local está indisponível. Reinicia o F1 Engineer.');
      $('connection').dataset.state = 'waiting';
      $('connection').lastElementChild.textContent = 'SERVIÇO INDISPONÍVEL';
    }
  }
}

function updateMode() {
  document.querySelectorAll('[data-mode]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.mode === mode)));
  $('demoSettings').hidden = mode !== 'demo';
}

document.querySelectorAll('[data-mode]').forEach((button) => button.addEventListener('click', () => {
  if (mode === button.dataset.mode) return;
  mode = button.dataset.mode;
  localStorage.setItem('f1-source', mode);
  generation++;
  radio.clear();
  updateMode();
  refresh();
}));

function zoom(factor, center = cursor ?? progress ?? (range[0] + range[1]) / 2) {
  const span = Math.max(0.075, Math.min(1, (range[1] - range[0]) * factor));
  const left = Math.max(0, Math.min(1 - span, center - span / 2));
  range = [left, left + span];
  draw();
}
$('zoomIn').addEventListener('click', () => zoom(0.65));
$('zoomOut').addEventListener('click', () => zoom(1 / 0.65));
$('zoomReset').addEventListener('click', () => { range = [0, 1]; draw(); });
$('follow').addEventListener('click', () => { cursor = null; pinned = false; draw(); });
$('trace').addEventListener('wheel', (event) => {
  if (!event.ctrlKey) return;
  event.preventDefault();
  zoom(event.deltaY < 0 ? 0.8 : 1.25, pointerDistance($('trace'), event.offsetX, range));
}, { passive: false });
$('trace').addEventListener('pointermove', (event) => {
  if (pinned) return;
  cursor = pointerDistance($('trace'), event.offsetX, range);
  draw();
});
$('trace').addEventListener('click', (event) => {
  pinned = !pinned;
  cursor = pinned ? pointerDistance($('trace'), event.offsetX, range) : null;
  draw();
});
$('trace').addEventListener('pointerleave', () => { if (!pinned) { cursor = null; draw(); } });
$('trace').addEventListener('keydown', (event) => {
  if (event.key === 'Escape') { cursor = null; pinned = false; draw(); return; }
  if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  const step = (range[1] - range[0]) * (event.key === 'ArrowRight' ? 0.01 : -0.01);
  cursor = Math.max(range[0], Math.min(range[1], (cursor ?? progress ?? range[0]) + step));
  pinned = true;
  draw();
});
new ResizeObserver(draw).observe($('trace'));
new ResizeObserver(draw).observe($('map'));
document.fonts.ready.then(draw);

function updateNav() {
  const hash = location.hash || '#painel';
  document.querySelectorAll('[data-nav]').forEach((link) => {
    const selected = link.hash === hash;
    link.classList.toggle('selected', selected);
    if (selected) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
}
window.addEventListener('hashchange', updateNav);
$('fullscreen').addEventListener('click', async () => {
  if (document.fullscreenElement) await document.exitFullscreen();
  else await document.documentElement.requestFullscreen();
});
document.addEventListener('fullscreenchange', () => {
  const active = Boolean(document.fullscreenElement);
  icon($('fullscreen').firstElementChild, active ? 'minimize' : 'maximize');
  $('fullscreen').setAttribute('aria-label', active ? 'Sair do ecrã inteiro' : 'Ecrã inteiro');
  $('fullscreen').title = $('fullscreen').getAttribute('aria-label');
});

function status(message = '') {
  show('radioStatus', message);
  $('radioStatus').hidden = !message;
}
function toggleVoice(enable) {
  if (enable && !radio.ready()) {
    status('Instala uma voz local em inglês. Consulta as definições.');
    return false;
  }
  radio.enabled = enable;
  if (enable) radio.unlock();
  $('audioToggle').setAttribute('aria-pressed', String(enable));
  $('audioToggle').lastElementChild.textContent = enable ? 'Som on' : 'Som off';
  icon($('audioToggle').firstElementChild, enable ? 'volume-2' : 'volume-x');
  if (!enable) radio.clear();
  status();
  return true;
}
$('audioToggle').addEventListener('click', () => {
  if (toggleVoice(!radio.enabled) && radio.enabled) radio.say('Radio check. Engineer here.', 0);
});

function syncSettings() {
  const localVoice = voice();
  radio.piper = Boolean(config.piper);
  show('voiceStatus', config.piper ? 'Piper local disponível em inglês britânico.' :
    localVoice ? 'Voz instalada: ' + localVoice.name + '.' :
      'Para adicionar a voz britânica, abre Setup-Radio.cmd na pasta do projeto.');
  show('whisperStatus', config.whisper ? 'Whisper local disponível para o microfone.' :
    'Microfone: abre Setup-Radio.cmd na pasta do projeto para instalar o Whisper local.');
  show('cloudStatus', config.cloud ? 'Modelo: ' + (config.model ?? 'opencode/big-pickle').replace('opencode/', '') +
    '. Seguem a pergunta em texto, as últimas falas e os dados necessários. O áudio fica local.' :
    'OpenCode por configurar. As respostas locais estão disponíveis.');
  $('cloud').disabled = !config.cloud;
  $('testVoice').disabled = !radio.ready();
  show('udpPort', config.udpPort ?? 20777);
}
document.querySelectorAll('[data-settings]').forEach((button) => button.addEventListener('click', async () => {
  syncSettings();
  $('settings').showModal();
  try { config = await request('/api/config'); } catch { /* Keep the last settings status. */ }
  syncSettings();
}));
window.speechSynthesis?.addEventListener('voiceschanged', syncSettings);
$('testVoice').addEventListener('click', () => {
  if (toggleVoice(true)) radio.say('Radio check. Good lap. Keep this pace.', 1);
});
$('cloud').checked = localStorage.getItem('f1-big-pickle') === 'on';
$('cloud').addEventListener('change', () => localStorage.setItem('f1-big-pickle', $('cloud').checked ? 'on' : 'off'));
for (const [id, method, event] of [
  ['demoSession', () => ({ session: $('demoSession').value }), 'change'],
  ['incident', () => ({ incident: true }), 'click'],
]) {
  $(id).addEventListener(event, async () => {
    try {
      await request('/api/demo', method());
      $('settings').close();
      await refresh();
    } catch (error) {
      $('settings').close();
      status(error.message);
    }
  });
}

async function ask(question) {
  if (!question.trim() || asking) return;
  asking = true;
  const which = generation;
  const key = radioKey;
  const history = radioMessages.slice(0, 4).reverse().map(({ kind, text }) => ({ kind, text: text.slice(0, 260) }));
  $('send').disabled = true;
  $('mic').disabled = true;
  $('question').value = '';
  radioMessages.unshift({ kind: 'pilot', label: 'PILOTO', text: question, at: Date.now(), priority: 0 });
  radioMessages.length = Math.min(radioMessages.length, 20);
  renderRadio();
  status('Engenheiro a responder…');
  try {
    const reply = await request('/api/ask', { question, mode, cloud: $('cloud').checked && config.cloud, history });
    if (which !== generation || key !== radioKey) {
      status('A sessão mudou. Repete a pergunta.');
      return;
    }
    radioMessages.unshift({ kind: 'engineer', label: 'ENGENHEIRO · ' + reply.source.toUpperCase(), text: reply.text, at: Date.now(), priority: 1 });
    renderRadio();
    radio.say(reply.text, 1);
    const modelStatus = { quota: 'Limite gratuito do OpenCode atingido. Resposta local.', unavailable: 'OpenCode sem resposta. Resposta local.' };
    status(modelStatus[reply.modelUnavailable] ?? '');
  } catch (error) {
    status(error.message);
  } finally {
    asking = false;
    $('send').disabled = false;
    $('mic').disabled = false;
  }
}
$('radioForm').addEventListener('submit', (event) => {
  event.preventDefault();
  if (!capturing) ask($('question').value);
});
async function stopMic() {
  if (!finishRecording) return;
  clearTimeout(stopTimer);
  const finish = finishRecording;
  finishRecording = null;
  $('mic').classList.remove('recording');
  $('mic').lastElementChild.textContent = 'A transcrever…';
  $('mic').disabled = true;
  try {
    const audio = await finish();
    if (audio.byteLength < 8044) throw new Error('Grava pelo menos um quarto de segundo.');
    status('A transcrever no PC…');
    const { question } = await request('/api/transcribe', audio);
    if (!question) throw new Error('Não detetei fala. Tenta outra vez.');
    if (generation !== recordingGeneration || radioKey !== recordingSession) {
      throw new Error('A sessão mudou. Repete a pergunta.');
    }
    await ask(question);
  } catch (error) {
    status(error.message);
  } finally {
    capturing = false;
    $('mic').disabled = false;
    $('mic').lastElementChild.textContent = 'Carrega para falar';
  }
}
$('mic').addEventListener('click', async () => {
  if (finishRecording) return stopMic();
  if (capturing || asking) return;
  if (!radio.enabled && radio.ready()) toggleVoice(true);
  capturing = true;
  $('mic').disabled = true;
  try {
    config = await request('/api/config');
    if (!config.whisper) throw new Error('Instala o Whisper local. As instruções estão nas definições.');
    radio.clear();
    recordingGeneration = generation;
    recordingSession = radioKey;
    finishRecording = await recorder();
    $('mic').classList.add('recording');
    $('mic').lastElementChild.textContent = 'A gravar · parar';
    status();
    stopTimer = setTimeout(stopMic, 14500);
  } catch (error) {
    status(error.name === 'NotAllowedError' ? 'Permite o microfone neste browser e tenta outra vez.' : error.message);
    capturing = false;
  } finally {
    $('mic').disabled = false;
  }
});

makeTyres();
applyLayout();
updateNav();
updateMode();
syncSettings();
request('/api/config').then((value) => { config = value; syncSettings(); }).catch(() => {});
async function tick() {
  await refresh();
  setTimeout(tick, mode === 'demo' ? 320 : 220);
}
tick();
