const COLUMNS = 24;
const ROWS = 16;
const STORAGE = 'f1-dashboard-v3';
const accents = new Set(['red', 'amber', 'ice', 'team']);
const metrics = [
  ['position', 'Posição'], ['lap', 'Volta'], ['best', 'Melhor volta'],
  ['last', 'Última volta'], ['gap', 'Intervalo à frente'],
];
const definitions = [
  { id: 'track', selector: '.track-panel', title: 'Mapa de pista', geometry: [0, 0, 5, 6] },
  { id: 'laps', selector: '.laps-panel', title: 'Histórico de voltas', geometry: [0, 6, 5, 5] },
  { id: 'trace', selector: '.trace-panel', title: 'Gráfico de telemetria', geometry: [5, 0, 14, 11] },
  { id: 'readout', selector: '.inspector', title: 'Leitura no cursor', geometry: [19, 0, 5, 5] },
  { id: 'car', selector: '.car-panel', title: 'Carro ao vivo', geometry: [19, 5, 5, 6] },
  { id: 'timing', selector: '.timing-panel', title: 'Classificação', geometry: [0, 11, 12, 5], nav: 'tempos' },
  { id: 'radio', selector: '.radio-panel', title: 'Rádio de corrida', geometry: [12, 11, 12, 5], nav: 'radio' },
];
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const integer = (value, fallback) => Number.isFinite(value) ? Math.round(value) : fallback;

function readableAccent(color) {
  if (!/^#[0-9a-f]{6}$/i.test(color ?? '')) return null;
  const rgb = color.slice(1).match(/../g).map((byte) => parseInt(byte, 16));
  const luminance = (values) => values.reduce((total, value, i) => {
    const s = value / 255;
    const linear = s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    return total + linear * [0.2126, 0.7152, 0.0722][i];
  }, 0);
  let adjusted = rgb;
  for (let fraction = 0.1; luminance(adjusted) < 0.34; fraction += 0.1) {
    adjusted = rgb.map((v) => Math.round(v + (255 - v) * fraction));
  }
  return 'rgb(' + adjusted.join(', ') + ')';
}

function constrain(id, rectangle, fallback) {
  const minWidth = id === 'trace' ? 7 : 4;
  const minHeight = id === 'trace' ? 5 : 3;
  const w = clamp(integer(rectangle.w, fallback.w), minWidth, COLUMNS);
  const h = clamp(integer(rectangle.h, fallback.h), minHeight, ROWS);
  const x = clamp(integer(rectangle.x, fallback.x), 0, COLUMNS - w);
  const y = clamp(integer(rectangle.y, fallback.y), 0, ROWS - h);
  return { x, y, w, h };
}

function fromStorage(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}

function initialLayout(channelKeys, saved) {
  const modules = definitions.map(({ id, geometry: [x, y, w, h] }) => {
    const item = Array.isArray(saved?.modules) ? saved.modules.find((module) => (module?.id ?? module?.key) === id) : null;
    const original = { x, y, w, h };
    return {
      id, ...constrain(id, item ?? original, original),
      enabled: item?.enabled !== false,
    };
  });
  const savedOrder = Array.isArray(saved?.modules) ? saved.modules.map((item) => item?.id ?? item?.key) : [];
  const rank = (id) => savedOrder.includes(id) ? savedOrder.indexOf(id) : savedOrder.length;
  modules.sort((a, b) => rank(a.id) - rank(b.id));
  const channels = Array.isArray(saved?.channels) ? channelKeys.filter((key) => saved.channels.includes(key)) : channelKeys;
  return {
    modules, channels: channels.length ? channels : channelKeys,
    accent: accents.has(saved?.accent) ? saved.accent : 'red',
    metrics: metrics.map(([id]) => id).filter((id) => !Array.isArray(saved?.metrics) || saved.metrics.includes(id)),
  };
}

export function mountLayout(channels, redraw) {
  const $ = (id) => document.getElementById(id);
  const board = $('dashboard');
  const edit = $('layoutEdit');
  const dialog = $('layout');
  const geometry = $('moduleGeometry');
  const channelKeys = channels.map(({ key }) => key);
  const registry = new Map(definitions.map((definition) => [definition.id, {
    ...definition, panel: board.querySelector(definition.selector),
  }]));
  let saved = initialLayout(channelKeys, fromStorage(STORAGE) ?? fromStorage('f1-layout-v2'));
  let editing = false;
  let selected = 'trace';
  let drag = null;
  let team;

  function save() {
    localStorage.setItem(STORAGE, JSON.stringify(saved));
  }

  function paintAccent() {
    const root = document.documentElement;
    root.dataset.accent = saved.accent;
    const status = $('teamAccentStatus');
    status.hidden = saved.accent !== 'team';
    root.style.removeProperty('--team-accent');
    if (saved.accent === 'team') {
      status.textContent = team?.name ?? 'À espera da equipa';
      const accent = readableAccent(team?.color);
      if (accent) root.style.setProperty('--team-accent', accent);
    }
  }

  function place(panel, item) {
    panel.style.setProperty('--x', String(item.x + 1));
    panel.style.setProperty('--y', String(item.y + 1));
    panel.style.setProperty('--w', String(item.w));
    panel.style.setProperty('--h', String(item.h));
    panel.style.setProperty('--layer', String(saved.modules.indexOf(item) + 1));
  }

  function paint() {
    paintAccent();
    $('layoutAccent').value = saved.accent;
    for (const [id] of metrics) $(id).parentElement.hidden = !saved.metrics.includes(id);
    for (const item of saved.modules) {
      const { panel, nav } = registry.get(item.id);
      panel.hidden = !item.enabled;
      place(panel, item);
      if (nav) document.querySelector('[data-nav][href="#' + nav + '"]').hidden = !item.enabled;
    }
  }

  function setEditing(enabled) {
    if (!enabled && drag) {
      const { item, original, target, pointer } = drag;
      drag = null;
      target.classList.remove('dragging');
      apply(item, original, false);
      if (board.hasPointerCapture(pointer)) board.releasePointerCapture(pointer);
      redraw();
    }
    editing = enabled;
    board.classList.toggle('editing', enabled);
    edit.setAttribute('aria-pressed', String(enabled));
    edit.lastElementChild.textContent = enabled ? 'Concluir' : 'Editar';
    edit.setAttribute('aria-label', enabled ? 'Concluir edição' : 'Editar posição e tamanho');
    $('layoutHelp').hidden = !enabled;
    board.querySelectorAll('[data-geometry]').forEach((handle) => { handle.hidden = !enabled; });
  }

  function apply(item, rectangle, commit = true) {
    Object.assign(item, constrain(item.id, rectangle, item));
    place(registry.get(item.id).panel, item);
    if (commit) {
      save();
      redraw();
    }
  }

  function raise(item) {
    saved.modules = saved.modules.filter((other) => other !== item).concat(item);
    paint();
    save();
  }

  function renderGeometry() {
    const item = saved.modules.find(({ id }) => id === selected);
    const title = document.createElement('h3');
    title.textContent = registry.get(item.id).title;
    const fields = document.createElement('div');
    fields.className = 'geometry-fields';
    for (const [key, name, offset, upper] of [
      ['x', 'Coluna', 1, COLUMNS], ['y', 'Linha', 1, ROWS],
      ['w', 'Largura', 0, COLUMNS], ['h', 'Altura', 0, ROWS],
    ]) {
      const label = document.createElement('label');
      label.textContent = name;
      const input = document.createElement('input');
      input.type = 'number';
      input.min = '1';
      input.max = String(upper);
      input.value = String(item[key] + offset);
      input.dataset.field = key;
      input.addEventListener('change', () => {
        const value = input.valueAsNumber;
        apply(item, { ...item, [key]: value - offset });
        for (const field of fields.querySelectorAll('input')) {
          field.value = String(item[field.dataset.field] + (['x', 'y'].includes(field.dataset.field) ? 1 : 0));
        }
      });
      label.append(input);
      fields.append(label);
    }
    const front = document.createElement('button');
    front.className = 'secondary-button';
    front.type = 'button';
    front.textContent = 'Trazer para a frente';
    front.addEventListener('click', () => raise(item));
    geometry.replaceChildren(title, fields, front);
  }

  function renderOptions() {
    $('moduleControls').replaceChildren(...definitions.map(({ id, title }) => {
      const item = saved.modules.find((module) => module.id === id);
      const row = document.createElement('div');
      row.className = 'module-row';
      const label = document.createElement('label');
      const check = document.createElement('input');
      check.type = 'checkbox';
      check.checked = item.enabled;
      check.addEventListener('change', () => {
        item.enabled = check.checked;
        paint();
        save();
        redraw();
      });
      label.append(check, title);
      const measure = document.createElement('button');
      measure.type = 'button';
      measure.className = 'secondary-button';
      measure.textContent = 'Posição e tamanho';
      measure.setAttribute('aria-label', 'Posição e tamanho de ' + title);
      measure.addEventListener('click', () => {
        selected = id;
        renderGeometry();
        geometry.querySelector('input').focus();
      });
      row.append(label, measure);
      return row;
    }));
    $('channelControls').replaceChildren(...channels.map(({ key, title }) => {
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = saved.channels.includes(key);
      input.disabled = input.checked && saved.channels.length === 1;
      input.dataset.channel = key;
      input.addEventListener('change', () => {
        saved.channels = input.checked ? [...saved.channels, key] : saved.channels.filter((entry) => entry !== key);
        save();
        redraw();
        const toggles = $('channelControls').querySelectorAll('input');
        toggles.forEach((toggle) => { toggle.disabled = toggle.checked && saved.channels.length === 1; });
      });
      label.append(input, title);
      return label;
    }));
    $('metricControls').replaceChildren(...metrics.map(([id, title]) => {
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = saved.metrics.includes(id);
      input.addEventListener('change', () => {
        saved.metrics = input.checked ? [...saved.metrics, id] : saved.metrics.filter((key) => key !== id);
        paint();
        save();
      });
      label.append(input, title);
      return label;
    }));
    geometry.hidden = false;
    renderGeometry();
  }

  for (const [id, { panel, title }] of registry) {
    panel.dataset.widget = id;
    for (const [action, name, symbol] of [['move', 'Mover', '↕'], ['resize', 'Redimensionar', '◢']]) {
      const handle = document.createElement('button');
      handle.type = 'button';
      handle.className = 'geometry-handle';
      handle.dataset.geometry = action;
      handle.hidden = true;
      handle.textContent = symbol;
      handle.title = name + ' ' + title;
      handle.setAttribute('aria-label', name + ' ' + title + ' com as setas');
      handle.addEventListener('keydown', (event) => {
        const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
        if (!direction) return;
        event.preventDefault();
        const item = saved.modules.find((module) => module.id === id);
        const [dx, dy] = direction.map((part) => part * (event.shiftKey ? 2 : 1));
        const next = action === 'move' ? { ...item, x: item.x + dx, y: item.y + dy } :
          { ...item, w: Math.min(COLUMNS - item.x, item.w + dx), h: Math.min(ROWS - item.y, item.h + dy) };
        apply(item, next);
        raise(item);
      });
      panel.append(handle);
    }
  }

  board.addEventListener('pointerdown', (event) => {
    if (!editing || event.button !== 0 || !matchMedia('(min-width: 896px)').matches) return;
    const target = event.target.closest('[data-widget]');
    if (!target) return;
    const handle = event.target.closest('[data-geometry]');
    if (!handle && (!event.target.closest('.panel-head') || event.target.closest('button, a, input'))) return;
    const item = saved.modules.find(({ id }) => id === target.dataset.widget);
    const bounds = board.getBoundingClientRect();
    const gap = parseFloat(getComputedStyle(board).columnGap);
    drag = {
      item, target, original: { ...item }, startX: event.clientX, startY: event.clientY,
      cellX: (bounds.width + gap) / COLUMNS, cellY: (bounds.height + gap) / ROWS,
      mode: handle?.dataset.geometry ?? 'move', pointer: event.pointerId,
    };
    target.classList.add('dragging');
    board.setPointerCapture(event.pointerId);
    event.preventDefault();
  });

  board.addEventListener('pointermove', (event) => {
    if (!drag || drag.pointer !== event.pointerId) return;
    const { original, item } = drag;
    const dx = Math.round((event.clientX - drag.startX) / drag.cellX);
    const dy = Math.round((event.clientY - drag.startY) / drag.cellY);
    const next = drag.mode === 'move' ? { ...original, x: original.x + dx, y: original.y + dy } : {
      ...original, w: Math.min(COLUMNS - original.x, original.w + dx),
      h: Math.min(ROWS - original.y, original.h + dy),
    };
    apply(item, next, false);
  });

  function endDrag(event, cancelled) {
    if (!drag || event.pointerId !== drag.pointer) return;
    const { item, original, target } = drag;
    drag = null;
    target.classList.remove('dragging');
    if (cancelled) apply(item, original, false);
    else if (['x', 'y', 'w', 'h'].some((key) => original[key] !== item[key])) raise(item);
    redraw();
  }
  board.addEventListener('pointerup', (event) => endDrag(event, false));
  board.addEventListener('pointercancel', (event) => endDrag(event, true));
  board.addEventListener('lostpointercapture', (event) => endDrag(event, true));

  edit.addEventListener('click', () => {
    if (!matchMedia('(min-width: 896px)').matches) {
      renderOptions();
      dialog.showModal();
      return;
    }
    setEditing(!editing);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && editing && !dialog.open) setEditing(false);
  });
  $('layoutOpen').addEventListener('click', () => { renderOptions(); dialog.showModal(); });
  $('layoutReset').addEventListener('click', () => {
    saved = initialLayout(channelKeys);
    selected = 'trace';
    paint();
    save();
    renderOptions();
    redraw();
  });
  $('layoutAccent').addEventListener('change', (event) => {
    if (!accents.has(event.target.value)) return;
    saved.accent = event.target.value;
    paint();
    save();
    redraw();
  });
  paint();
  return {
    get channels() { return saved.channels; },
    setTeam(next) {
      if (team?.name === next?.name && team?.color === next?.color) return;
      team = next;
      paintAccent();
    },
  };
}
