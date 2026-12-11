// Tira as capturas da documentação (docs/media/*.png) e gera o ícone (build/icon.png),
// com a app real em modo de simulação.
//
// 1. npm run build
// 2. F1E_DATA=<pasta temporária> npm run server   (noutro terminal)
// 3. npx electron scripts/capture.cjs
const { app, BrowserWindow } = require('electron');
const { mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const BASE = process.env.F1E_URL || 'http://127.0.0.1:4785';
const root = join(__dirname, '..');
const media = join(root, 'docs', 'media');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
app.commandLine.appendSwitch('force-device-scale-factor', '1');

const ICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="96" fill="#15151e"/>
  <path d="M60 150 H452 L412 362 H20 Z" fill="#e10600"/>
  <text x="226" y="318" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="190" fill="#fff" font-style="italic">F1</text>
  <rect x="96" y="398" width="320" height="22" rx="4" fill="#00d85a"/>
  <rect x="96" y="398" width="200" height="22" rx="4" fill="#b14cff"/>
</svg>`;

async function source(win, kind) {
  await win.webContents.executeJavaScript(`fetch('/api/source',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({source:'sim',kind:'${kind}'})}).then(r=>r.ok)`);
}

async function shot(win, name, page, prep) {
  await win.loadURL(`${BASE}/#${page}`);
  await wait(3500);
  if (prep) { await win.webContents.executeJavaScript(prep); await wait(800); }
  const img = await win.webContents.capturePage();
  writeFileSync(join(media, `${name}.png`), img.toPNG());
  console.log('captura', name);
}

app.whenReady().then(async () => {
  mkdirSync(media, { recursive: true });
  mkdirSync(join(root, 'build'), { recursive: true });

  const icon = new BrowserWindow({ width: 512, height: 512, show: false, webPreferences: { offscreen: true } });
  await icon.loadURL(`data:text/html,<body style="margin:0;background:transparent">${encodeURIComponent(ICON)}</body>`);
  await wait(500);
  writeFileSync(join(root, 'build', 'icon.png'), (await icon.webContents.capturePage()).toPNG());
  writeFileSync(join(root, 'build', 'icon.svg'), ICON);
  console.log('ícone');

  const win = new BrowserWindow({ width: 1920, height: 1080, useContentSize: true, show: false, frame: false, webPreferences: { backgroundThrottling: false } });
  await win.loadURL(BASE);
  for (const kind of ['corrida', 'quali', 'treinos']) {
    await source(win, kind);
    await wait(kind === 'corrida' ? 45000 : 20000); // deixa a volta avançar para os gráficos terem dados
    await shot(win, kind, 'painel');
  }
  await source(win, 'corrida');
  await wait(45000);
  await shot(win, 'setup', 'setup', `(() => {
    const b = [...document.querySelectorAll('button')];
    const cell = (t) => b.find((x) => (x.getAttribute('aria-label') || '').startsWith(t));
    cell('Curvas lentas, entrada')?.click();
    const c2 = cell('Curvas médias, meio'); c2?.click();
    b.find((x) => x.textContent === 'Patina à saída')?.click();
  })()`);
  await shot(win, 'personalizar', 'personalizar', `document.querySelector('[aria-label^="Mapa e mini-setores"]')?.focus()`);
  await shot(win, 'definicoes', 'definicoes');
  app.quit();
});
