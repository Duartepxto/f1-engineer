import { drawMap, drawTrace } from './charts.js';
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
let channel = 'speed';
let cursor = null;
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

function draw() {
  if (!state) return;
  const data = state.connected ? state : { ...state, trace: [], bestTrace: [], map: [] };
  show('plotValue', drawTrace($('trace'), data, channel, cursor));
  drawMap($('map'), data);
  $('traceEmpty').hidden = data.trace.length >= 2;
  $('mapEmpty').hidden = data.map.length >= 2;
}

function render(data) {
  const key = data.mode + ':' + data.epoch;
  if (key !== radioKey) {
    radioKey = key;
    radioMessages = [];
    heard = new Set();
    radio.clear();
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
  show('positionFoot', session.type === 'Corrida' ? 'na classificação' : 'na sessão');
  metric('lap', car.lap > 0 ? String(car.lap) : '—', activeSession && session.totalLaps > 0 ? '/ ' + session.totalLaps : '');
  show('sector', car.sector > 0 && car.sector < 4 ? 'Setor ' + car.sector + ' de 3' : 'Setor —');
  show('best', lapTime(data.connected ? data.best : 0));
  show('last', lapTime(data.connected ? data.lastLap : 0));
  const delta = data.connected && data.lastLap && data.best ? (data.lastLap - data.best) / 1000 : null;
  show('lastFoot', delta === null ? 'Sem referência' : (delta >= 0 ? '+' : '') + delta.toFixed(3) + ' s vs. melhor');
  metric('gap', miles(car.gap), 's');
  show('gapFoot', data.connected && data.ahead ? data.ahead.name : 'Sem referência');
  metric('speed', number(car.speed), 'km/h');
  const gear = Number.isFinite(car.gear) ? (car.gear > 0 ? car.gear + '.ª relação' : (car.gear === 0 ? 'Neutro' : 'Marcha-atrás')) : 'Relação —';
  show('speedFoot', gear + (typeof car.drs === 'boolean' ? ' · DRS ' + (car.drs ? 'aberto' : 'fechado') : ''));
  show('trackName', activeSession ? session.track : 'Circuito —');
  show('trackSize', activeSession && session.trackLength ? (session.trackLength / 1000).toFixed(3) + ' KM' : '— KM');
  const flag = $('flag');
  const red = data.connected && data.alerts.some((a) => a.text === 'Bandeira vermelha.' && Date.now() - a.at < 12000);
  const caution = activeSession && [1, 2].includes(session.safety);
  flag.dataset.state = !activeSession ? 'idle' : red ? 'red' : caution ? 'caution' : 'green';
  flag.lastChild.textContent = !activeSession ? 'SEM DADOS' : red ? 'BANDEIRA VERMELHA' : caution
    ? (session.safety === 2 ? 'SAFETY CAR VIRTUAL' : 'SAFETY CAR') : 'PISTA LIVRE';
  show('mapStatus', mode === 'demo' ? 'Traçado simulado' : 'Traçado registado');
  renderTiming(data.connected ? data.timing : []);
  renderTyres(car);
  show('fuel', Number.isFinite(car.fuel) ? number(car.fuel, 1) + ' kg' : '—');
  show('fuelLaps', Number.isFinite(car.fuelLaps) ? number(car.fuelLaps, 1) + ' voltas estimadas' : 'Estimativa —');
  show('ers', Number.isFinite(car.ers) ? car.ers + '%' : '—');
  $('ersFill').style.width = (car.ers ?? 0) + '%';
  show('footerSource', mode === 'demo' ? 'Dados simulados' : 'F1 25 · UDP ' + (data.udpPort ?? 20777));
  if (mode === 'live') {
    show('footerLink', data.connected && data.age !== null ? 'Último pacote · ' + data.age + ' ms' : 'Áudio local · PT-PT');
  } else {
    show('footerLink', 'Áudio local · PT-PT');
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

document.querySelectorAll('[data-channel]').forEach((button) => button.addEventListener('click', () => {
  channel = button.dataset.channel;
  document.querySelectorAll('[data-channel]').forEach((el) => el.setAttribute('aria-pressed', String(el === button)));
  draw();
}));
$('trace').addEventListener('pointermove', (event) => { cursor = event.offsetX; draw(); });
$('trace').addEventListener('pointerleave', () => { cursor = null; draw(); });
$('trace').addEventListener('keydown', (event) => {
  if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  cursor = Math.max(43, Math.min($('trace').clientWidth - 18, (cursor ?? 43) + (event.key === 'ArrowRight' ? 12 : -12)));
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
$('radioJump').addEventListener('click', () => {
  location.hash = 'radio';
  $('question').focus({ preventScroll: true });
  $('radio').scrollIntoView({ block: 'nearest' });
});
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
    status('Instala a voz local PT-PT. Consulta as definições.');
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
  if (toggleVoice(!radio.enabled) && radio.enabled) radio.say('Rádio ligado.', 0);
});

function syncSettings() {
  const localVoice = voice();
  radio.piper = Boolean(config.piper);
  show('voiceStatus', config.piper ? 'Piper local disponível em português de Portugal.' :
    localVoice ? 'Voz instalada: ' + localVoice.name + '.' :
      'Para adicionar a voz PT-PT, abre Setup-Radio.cmd na pasta do projeto.');
  show('whisperStatus', config.whisper ? 'Whisper local disponível para o microfone.' :
    'Microfone: abre Setup-Radio.cmd na pasta do projeto para instalar o Whisper local.');
  show('cloudStatus', config.cloud ? 'Apenas o texto da pergunta e os dados necessários seguem para o OpenCode.' :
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
  if (toggleVoice(true)) radio.say('Engenheiro a postos. Rádio em português de Portugal.', 1);
});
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
  $('send').disabled = true;
  $('mic').disabled = true;
  $('question').value = '';
  radioMessages.unshift({ kind: 'pilot', label: 'PILOTO', text: question, at: Date.now(), priority: 0 });
  radioMessages.length = Math.min(radioMessages.length, 20);
  renderRadio();
  status('Engenheiro a responder…');
  try {
    const reply = await request('/api/ask', { question, mode, cloud: $('cloud').checked && config.cloud });
    if (which !== generation || key !== radioKey) {
      status('A sessão mudou. Repete a pergunta.');
      return;
    }
    radioMessages.unshift({ kind: 'engineer', label: 'ENGENHEIRO · ' + reply.source.toUpperCase(), text: reply.text, at: Date.now(), priority: 1 });
    renderRadio();
    radio.say(reply.text, 1);
    status();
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
updateNav();
updateMode();
syncSettings();
request('/api/config').then((value) => { config = value; syncSettings(); }).catch(() => {});
async function tick() {
  await refresh();
  setTimeout(tick, mode === 'demo' ? 320 : 220);
}
tick();
