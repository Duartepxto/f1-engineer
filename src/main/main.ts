// Processo principal do Electron: arranca o serviço de telemetria e abre a janela
// no monitor escolhido (por omissão o segundo, em ecrã inteiro).
import { app, BrowserWindow, ipcMain, screen, shell, Menu } from 'electron';
import { join } from 'node:path';
import { startServer } from '../server/server';

// O mesmo nome de pasta que o serviço usa sozinho (npm run server): %APPDATA%\F1 Engineer
app.setName('F1 Engineer');

let win: BrowserWindow | null = null;
let srv: Awaited<ReturnType<typeof startServer>> | null = null;

function targetDisplay() {
  const all = screen.getAllDisplays();
  const want = srv?.settings.value.appearance.display ?? 1;
  return all[want] ?? all.find((d) => d.id !== screen.getPrimaryDisplay().id) ?? screen.getPrimaryDisplay();
}

function applyWindow() {
  if (!win || !srv) return;
  const d = targetDisplay();
  const full = srv.settings.value.appearance.fullscreen;
  if (win.isFullScreen()) win.setFullScreen(false);
  win.setBounds(d.workArea);
  if (full) win.setFullScreen(true);
}

async function createWindow() {
  const dataDir = app.getPath('userData');
  const uiDir = join(app.getAppPath(), 'dist', 'ui');
  srv = await startServer({ dataDir, uiDir, httpPort: 4785, anyPortIfBusy: true });

  const d = targetDisplay();
  win = new BrowserWindow({
    x: d.workArea.x, y: d.workArea.y, width: d.workArea.width, height: d.workArea.height,
    backgroundColor: '#15151e',
    title: 'F1 Engineer',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });
  win.once('ready-to-show', () => { applyWindow(); win?.show(); });
  win.on('closed', () => { win = null; });

  // Links externos abrem no browser; a janela só navega dentro da app.
  const origin = `http://127.0.0.1:${srv.port}`;
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(origin)) e.preventDefault(); });
  win.webContents.on('before-input-event', (_e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') win?.setFullScreen(!win.isFullScreen());
    if (input.type === 'keyDown' && input.key === 'Escape' && win?.isFullScreen()) win.setFullScreen(false);
  });
  await win.loadURL(origin);
}

ipcMain.handle('displays', () => screen.getAllDisplays().map((d, i) => ({
  id: d.id, label: `Monitor ${i + 1} · ${d.size.width} × ${d.size.height}${d.id === screen.getPrimaryDisplay().id ? ' (principal)' : ''}`,
})));
ipcMain.on('apply-window', () => applyWindow());

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  Menu.setApplicationMenu(null);
  app.whenReady().then(createWindow).catch((e) => { console.error(e); app.quit(); });
  app.on('window-all-closed', () => { srv?.close(); app.quit(); });
}
