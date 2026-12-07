// Only for the local diagnostics page (the remote site window has no preload).
import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('mapa3d', {
  gpuReport: () => ipcRenderer.invoke('mapa3d:gpu-report'),
  setGpu: (pref: 'auto' | 'integrada') => ipcRenderer.invoke('mapa3d:set-gpu', pref),
  smokeDone: (webgl: { renderer: string; vendor: string } | null) => ipcRenderer.invoke('mapa3d:smoke-done', webgl),
});
