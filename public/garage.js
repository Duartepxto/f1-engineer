const storageKey = 'f1-garage-v1';
const upgradeKeys = ['aero', 'chassis', 'power', 'durability'];
const empty = () => ({ name: '', engine: '', notes: '', upgrades: {}, binding: null, share: false });
const value = (n, unit = '', digits = 0) => Number.isFinite(n) ? n.toFixed(digits) + unit : '—';
const lapTime = (ms) => ms > 0 ? Math.floor(ms / 60000) + ':' + (ms % 60000 / 1000).toFixed(3).padStart(6, '0') : '—';
const pressure = (values) => values?.every((n) => Number.isFinite(n) && n > 0)
  ? values.map((n) => n.toFixed(1)).join(' / ') + ' psi' : '—';
const match = (binding, identity) => Boolean(identity?.number) &&
  binding.teamId === identity.teamId && binding.number === identity.number;

function readProfiles() {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey));
    if (Array.isArray(data?.profiles)) return data;
  } catch {
    // An unreadable garage can be opened with a blank profile.
  }
  return { profiles: [], active: '' };
}

function list(target, rows) {
  const nodes = rows.flatMap(([label, reading]) => {
    const term = document.createElement('dt');
    const data = document.createElement('dd');
    term.textContent = label;
    data.textContent = reading;
    return [term, data];
  });
  target.replaceChildren(...nodes);
}

export function mountGarage() {
  const $ = (id) => document.getElementById(id);
  const dialog = $('garage');
  const form = $('garageForm');
  const field = (name) => form.elements.namedItem(name);
  const stored = readProfiles();
  const select = $('profileSelect');
  let state;
  let editing = '';
  let bound = null;
  const active = () => stored.profiles.find((profile) => profile.id === stored.active);
  const detected = () => state?.mode === 'live' && state.connected ? state.identity : null;
  const save = () => localStorage.setItem(storageKey, JSON.stringify(stored));

  function fill(profile = empty()) {
    editing = profile.id ?? '';
    bound = profile.binding;
    for (const name of ['name', 'engine', 'notes']) field(name).value = profile[name];
    for (const key of upgradeKeys) field(key).value = profile.upgrades?.[key] ?? '';
    field('share').checked = profile.share;
    field('bind').checked = Boolean(bound);
    field('bind').disabled = !bound && !detected()?.number;
  }

  function syncSelect() {
    select.replaceChildren(new Option('Sem perfil', ''), ...stored.profiles.map(({ id, name }) => new Option(name, id)));
    select.value = active()?.id ?? '';
  }

  function renderReadings() {
    const identity = state?.identity;
    const demo = state?.mode === 'demo';
    const car = state?.connected ? state.car : {};
    const setup = state?.setup ?? state?.recordedSetup;
    const track = state?.session.track;
    $('garageIdentity').textContent = identity?.team
      ? identity.team + (identity.number ? ' · #' + identity.number : '')
      : identity?.number ? 'Carro #' + identity.number : 'À espera do carro';
    $('garageSource').textContent = demo ? 'Simulação' : state?.connected ? (track ?? 'UDP') : 'Sem sinal UDP';
    $('garageSetupStatus').textContent = setup ? (demo ? 'Setup da simulação' :
      state.setup ? 'Recebido por UDP' : 'Último setup recebido nesta sessão') : 'À espera do pacote de setup.';
    list($('garageSetup'), setup ? [
      ['Asas · frente/trás', value(setup.frontWing) + ' / ' + value(setup.rearWing)],
      ['Diferencial · on/off', value(setup.differentialOn, '%') + ' / ' + value(setup.differentialOff, '%')],
      ['Camber · frente/trás', value(setup.frontCamber, '°', 2) + ' / ' + value(setup.rearCamber, '°', 2)],
      ['Toe · frente/trás', value(setup.frontToe, '°', 2) + ' / ' + value(setup.rearToe, '°', 2)],
      ['Suspensão · frente/trás', value(setup.frontSuspension) + ' / ' + value(setup.rearSuspension)],
      ['Barras · frente/trás', value(setup.frontAntiRoll) + ' / ' + value(setup.rearAntiRoll)],
      ['Altura · frente/trás', value(setup.frontRideHeight) + ' / ' + value(setup.rearRideHeight)],
      ['Travões · pressão/repartição', value(setup.brakePressure, '%') + ' / ' + value(setup.brakeBias, '%')],
      ['Travão-motor', value(setup.engineBraking, '%')],
      ['Pressão alvo · FE/FD/TE/TD', pressure(setup.tyrePressures)],
      ['Carga inicial', value(setup.fuelLoad, ' kg', 1)],
    ] : []);
    const laps = (state?.history ?? []).filter(({ valid, time }) => valid && time > 0).slice(-5);
    const average = laps.length ? Math.round(laps.reduce((sum, lap) => sum + lap.time, 0) / laps.length) : null;
    list($('garagePerformance'), [
      ['Melhor volta', lapTime(state?.best)], ['Média · últimas ' + laps.length + ' válidas', lapTime(average)],
      ['Pico de velocidade registado', value(state?.peakSpeed, ' km/h')],
      ...(identity?.techLevel ? [['Nível técnico · F1 World', value(identity.techLevel)]] : []),
    ]);
    list($('garageCondition'), [
      ['Pressão ao vivo · FE/FD/TE/TD', pressure(car.pressures)],
      ['Temperatura do motor', car.engineTemp > 0 ? value(car.engineTemp, ' °C') : '—'],
      ['Potência instantânea · ICE/MGU-K', Number.isFinite(car.powerIceW) && Number.isFinite(car.powerMgukW)
        ? value(car.powerIceW / 1000, ' kW') + ' / ' + value(car.powerMgukW / 1000, ' kW') : '—'],
      ['Danos · asas frente E/D', value(car.damage?.frontLeftWing, '%') + ' / ' + value(car.damage?.frontRightWing, '%')],
      ['Danos · asa traseira', value(car.damage?.rearWing, '%')],
      ['Danos · fundo/difusor', value(car.damage?.floor, '%') + ' / ' + value(car.damage?.diffuser, '%')],
      ['Danos · motor/caixa', value(car.damage?.engine, '%') + ' / ' + value(car.damage?.gearbox, '%')],
      ...Object.entries(car.engineWear ?? {}).map(([part, wear]) => ['Desgaste · ' + part, value(wear, '%')]),
    ]);
    field('bind').disabled = !bound && !detected()?.number;
    const profile = active();
    if ($('profileStatus').dataset.saved !== 'true') {
      $('profileStatus').textContent = profile?.binding && !match(profile.binding, detected())
        ? 'Perfil guardado para outro carro. O rádio aguarda a correspondência UDP.'
        : profile ? 'Em uso no rádio: ' + profile.name : 'Seleciona ou guarda um perfil para o engenheiro.';
    }
  }

  $('garageOpen').addEventListener('click', () => {
    delete $('profileStatus').dataset.saved;
    syncSelect();
    fill(active());
    renderReadings();
    dialog.showModal();
  });
  select.addEventListener('change', () => {
    delete $('profileStatus').dataset.saved;
    stored.active = select.value;
    save();
    fill(active());
    renderReadings();
  });
  $('profileNew').addEventListener('click', () => {
    fill({ ...empty(), name: detected()?.team ?? '' });
    $('profileStatus').dataset.saved = 'true';
    $('profileStatus').textContent = 'Novo perfil. Guarda para o usar no rádio.';
    field('name').focus();
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const name = field('name').value.trim();
    if (!name) { field('name').focus(); return; }
    const car = detected();
    const binding = field('bind').checked ? (bound ?? (car?.number ? { teamId: car.teamId, number: car.number } : null)) : null;
    const record = {
      id: editing || crypto.randomUUID(), name, engine: field('engine').value.trim(), notes: field('notes').value.trim(),
      upgrades: Object.fromEntries(upgradeKeys.map((key) => [key, field(key).value.trim()])),
      binding, share: field('share').checked,
    };
    const index = stored.profiles.findIndex(({ id }) => id === record.id);
    if (index >= 0) stored.profiles[index] = record;
    else stored.profiles.push(record);
    stored.active = record.id;
    save();
    syncSelect();
    fill(record);
    $('profileStatus').dataset.saved = 'true';
    $('profileStatus').textContent = record.binding && !match(record.binding, detected())
      ? 'Perfil guardado. O rádio aguarda o carro associado.' : 'Perfil guardado e disponível no rádio.';
  });

  return {
    update(data) {
      state = data;
      if (dialog.open) renderReadings();
    },
    profile() {
      const record = active();
      return record && (!record.binding || match(record.binding, detected())) ? record : null;
    },
  };
}
