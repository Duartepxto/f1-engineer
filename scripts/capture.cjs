// Tira as capturas da documentação (docs/media/*.png),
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

  await wait(500);

  const win = new BrowserWindow({ width: 1920, height: 1080, useContentSize: true, show: false, frame: false, webPreferences: { offscreen: true, backgroundThrottling: false } });
  await win.loadURL(BASE);
  for (const kind of ['corrida', 'quali', 'treinos']) {
    await source(win, kind);
    await wait(kind === 'corrida' ? 45000 : 20000); // deixa a volta avançar para os gráficos terem dados
    await shot(win, kind, 'painel');
  }
  await source(win, 'corrida');
  await wait(45000);
  await shot(win, 'inicio', 'inicio');
  // o Histórico só tem o que mostrar se a pasta de dados já tiver uma gravação
  const recs = await win.webContents.executeJavaScript(`fetch('/api/recordings').then((r) => r.json())`);
  if (recs.length) {
    await win.loadURL(`${BASE}/#historico?file=${encodeURIComponent(recs[0].file)}`);
    await wait(15000); // reconstruir a sessão demora
    writeFileSync(join(media, 'historico.png'), (await win.webContents.capturePage()).toPNG());
    console.log('captura historico');
  }
  await shot(win, 'setup', 'setup', `(() => {
    const b = [...document.querySelectorAll('button')];
    const cell = (t) => b.find((x) => (x.getAttribute('aria-label') || '').startsWith(t));
    cell('Curvas lentas, entrada')?.click();
    const c2 = cell('Curvas médias, meio'); c2?.click();
    b.find((x) => x.textContent === 'Patina à saída')?.click();
  })()`);
  await shot(win, 'personalizar', 'personalizar', `document.querySelector('[aria-label^="Mapa e minissetores"]')?.focus()`);
  await shot(win, 'definicoes', 'definicoes');
  app.quit();
});
