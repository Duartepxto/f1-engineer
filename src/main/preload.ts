// Ponte mínima entre a interface e o Electron: lista de monitores e reaplicar a janela.
import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('f1e', {
  displays: () => ipcRenderer.invoke('displays'),
  apply: () => ipcRenderer.send('apply-window'),
  version: process.env.npm_package_version ?? '1.0',
});
