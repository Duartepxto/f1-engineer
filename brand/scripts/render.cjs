// Rasteriza páginas HTML/SVG locais para PNG com o Electron (sem dependências novas).
// Uso: npx electron brand/scripts/render.cjs <entrada.html|svg> <saida.png> <largura> <altura> [escala]
// ou:  npx electron brand/scripts/render.cjs --jobs jobs.json   ([{in,out,w,h,scale}])
const { app, BrowserWindow } = require('electron');
const { readFileSync, mkdirSync } = require('node:fs');
const { writeFileSync } = require('node:fs');
const { dirname, resolve, join } = require('node:path');
const { tmpdir } = require('node:os');
const { pathToFileURL } = require('node:url');

app.commandLine.appendSwitch('force-device-scale-factor', '1');
app.disableHardwareAcceleration();

const argv = process.argv.slice(process.argv.findIndex((a) => a.endsWith('render.cjs')) + 1);
const jobs = argv[0] === '--jobs'
  ? JSON.parse(readFileSync(argv[1], 'utf8'))
  : [{ in: argv[0], out: argv[1], w: +argv[2], h: +argv[3], scale: +(argv[4] || 1) }];

// BMP de 24 bits (o NSIS só aceita BMP nas imagens do instalador).
function bmp24(img) {
  const { width: w, height: h } = img.getSize();
  const src = img.toBitmap(); // BGRA
  const row = Math.ceil((w * 3) / 4) * 4;
  const buf = Buffer.alloc(54 + row * h);
  buf.write('BM', 0); buf.writeUInt32LE(buf.length, 2); buf.writeUInt32LE(54, 10);
  buf.writeUInt32LE(40, 14); buf.writeInt32LE(w, 18); buf.writeInt32LE(h, 22);
  buf.writeUInt16LE(1, 26); buf.writeUInt16LE(24, 28); buf.writeUInt32LE(row * h, 34);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, o = 54 + (h - 1 - y) * row + x * 3;
    buf[o] = src[i]; buf[o + 1] = src[i + 1]; buf[o + 2] = src[i + 2];
  }
  return buf;
}

app.whenReady().then(async () => {
  // Uma só janela para todos os trabalhos: muda de tamanho em cada um.
  const win = new BrowserWindow({ width: 1280, height: 1280, show: false, frame: false, transparent: true, useContentSize: true,
    webPreferences: { offscreen: true, zoomFactor: 1 } });
  for (const j of jobs) {
    const scale = j.scale || 1;
    win.setContentSize(Math.max(j.w, 1), Math.max(j.h, 1));
    const file = resolve(j.in);
    if (file.endsWith('.svg')) {
      // Uma página temporária ao lado do SVG, para o SVG ocupar exatamente w × h.
      const svg = readFileSync(file, 'utf8').replace('<svg', `<svg style="display:block;width:${j.w}px;height:${j.h}px"`).replace(/ width="[^"]+" height="[^"]+"/, '');
      const tmp = join(tmpdir(), `f1e-render-${process.pid}-${jobs.indexOf(j)}.html`);
      writeFileSync(tmp, `<!doctype html><html><body style="margin:0;background:transparent;overflow:hidden">${svg}</body></html>`);
      await win.loadFile(tmp);
    } else {
      await win.loadURL(pathToFileURL(file).href);
    }
    if (j.sel) await win.webContents.executeJavaScript(`(() => { const e = document.querySelector(${JSON.stringify(j.sel)}); window.scrollTo(0, e.offsetTop); })()`);
    await win.webContents.executeJavaScript('document.fonts.ready.then(() => new Promise(r => setTimeout(r, 150)))');
    let img = await win.webContents.capturePage({ x: 0, y: 0, width: j.w, height: j.h });
    if (scale !== 1) img = img.resize({ width: Math.round(j.w * scale), quality: 'best' });
    mkdirSync(dirname(resolve(j.out)), { recursive: true });
    writeFileSync(j.out, j.out.endsWith('.bmp') ? bmp24(img) : img.toPNG());
    console.log('png', j.out);
  }
  app.quit();
});
