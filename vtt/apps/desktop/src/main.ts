/**
 * Mapa 3D Paratus — desktop shell (Phase 0 spike). Opens the Paratus site in one window, on the dedicated GPU.
 * Remote content: sandboxed, no Node in the page, navigation limited to the site origin.
 *
 * Site address: --url=<https://…> | MAPA3D_URL | config.json "siteUrl" (next to the app or in the working dir).
 * --smoke=<png>: open the diagnostics page, save a screenshot + the GPU report next to it and quit (CI/dev check).
 */
import { app, BrowserWindow, ipcMain, session, shell, globalShortcut } from 'electron';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { linuxOffloadPlan, linuxOzoneSwitch, parseRegQuery, planApplied, readLinuxFacts, WINDOWS_GPU_KEY, windowsGpuValue, type GpuPreference, type OffloadPlan } from './gpu';

const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const prefsFile = () => join(app.getPath('userData'), 'preferencias.json');

function readPrefs(): { gpu: GpuPreference } {
  try {
    const p = JSON.parse(readFileSync(prefsFile(), 'utf8')) as { gpu?: unknown };
    return { gpu: p.gpu === 'integrada' ? 'integrada' : 'auto' };
  } catch {
    return { gpu: 'auto' };
  }
}
function writePrefs(p: { gpu: GpuPreference }): void {
  mkdirSync(dirname(prefsFile()), { recursive: true });
  writeFileSync(prefsFile(), JSON.stringify(p, null, 2));
}

function siteUrl(): string | undefined {
  const fromArg = arg('url') ?? process.env.MAPA3D_URL;
  if (fromArg) return fromArg;
  for (const dir of [dirname(process.execPath), process.resourcesPath, process.cwd()]) {
    const f = join(dir ?? '.', 'config.json');
    if (!existsSync(f)) continue;
    try {
      const c = JSON.parse(readFileSync(f, 'utf8')) as { siteUrl?: unknown };
      if (typeof c.siteUrl === 'string') return c.siteUrl;
    } catch {
      /* ignore broken config: diagnostics page explains */
    }
  }
  return undefined;
}

// ---- GPU selection: must happen before the GPU process starts (before `ready`) ----
const prefs = readPrefs();
let gpuPlan: OffloadPlan = { reason: '', env: {} };

if (process.platform === 'linux') {
  gpuPlan = linuxOffloadPlan(readLinuxFacts(), prefs.gpu);
  const ozone = linuxOzoneSwitch(gpuPlan, process.env);
  const ozoneArg = `--${ozone.name}=${ozone.value}`;
  if (ozone.value === 'x11') gpuPlan = { ...gpuPlan, reason: `${gpuPlan.reason} Janela via XWayland (NVIDIA no Wayland).` };
  // The display backend is chosen before this script runs: an x11 switch only works on the command line.
  const needsArg = ozone.value === 'x11' && !process.argv.includes(ozoneArg);
  if (ozone.value !== 'x11') app.commandLine.appendSwitch(ozone.name, ozone.value);
  if ((needsArg || (Object.keys(gpuPlan.env).length && !planApplied(gpuPlan, process.env))) && process.env.MAPA3D_GPU_RELAUNCHED !== '1') {
    // Relaunch with the offload variables (an AppImage must be relaunched from the .AppImage file, not its mount).
    const exe = process.env.APPIMAGE ?? process.execPath;
    const args = [...(needsArg ? [ozoneArg] : []), ...process.argv.slice(1)];
    const child = spawn(exe, args, { env: { ...process.env, ...gpuPlan.env, MAPA3D_GPU_RELAUNCHED: '1' }, detached: true, stdio: 'inherit' });
    child.unref();
    app.exit(0);
  }
} else if (process.platform === 'win32') {
  app.commandLine.appendSwitch(prefs.gpu === 'integrada' ? 'force_low_power_gpu' : 'force_high_performance_gpu');
  const want = windowsGpuValue(prefs.gpu);
  try {
    let current: string | undefined;
    try {
      current = parseRegQuery(execFileSync('reg', ['query', WINDOWS_GPU_KEY, '/v', process.execPath], { encoding: 'utf8', windowsHide: true }), process.execPath);
    } catch {
      current = undefined; // value (or key) does not exist yet
    }
    if (current !== want) {
      execFileSync('reg', ['add', WINDOWS_GPU_KEY, '/v', process.execPath, '/t', 'REG_SZ', '/d', want, '/f'], { windowsHide: true });
      gpuPlan = { reason: `Preferência de GPU do Windows gravada (${want}).`, env: {} };
      if (process.env.MAPA3D_GPU_RELAUNCHED !== '1') {
        process.env.MAPA3D_GPU_RELAUNCHED = '1'; // inherited by the relaunched process: never loops
        app.relaunch({ args: process.argv.slice(1) });
        app.exit(0);
      }
    } else gpuPlan = { reason: `Preferência de GPU do Windows: ${want}`, env: {} };
  } catch (e) {
    gpuPlan = { reason: `Não consegui gravar a preferência de GPU do Windows: ${(e as Error).message}`, env: {} };
  }
}

// ---- Windows ----
const SMOKE = arg('smoke');
let main: BrowserWindow | null = null;

function lockDown(win: BrowserWindow, allowedOrigin: string | null): void {
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (allowedOrigin && new URL(url).origin === allowedOrigin) return;
    e.preventDefault();
    if (/^https:\/\//.test(url)) void shell.openExternal(url);
  });
}

function openDiagnostics(): BrowserWindow {
  const win = new BrowserWindow({
    width: 760,
    height: 640,
    title: 'Diagnóstico — Mapa 3D Paratus',
    autoHideMenuBar: true,
    show: !SMOKE,
    webPreferences: { preload: join(__dirname, 'preload.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  lockDown(win, null);
  void win.loadFile(join(__dirname, '..', 'static', 'diagnostico.html'));
  return win;
}

async function gpuReport() {
  const info = (await app.getGPUInfo('complete')) as { gpuDevice?: { vendorId: number; deviceId: number; active: boolean; driverVendor?: string }[]; auxAttributes?: Record<string, unknown> };
  return {
    platform: `${process.platform} ${process.arch}`,
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    preference: readPrefs().gpu,
    plan: gpuPlan.reason,
    offloadEnv: gpuPlan.env,
    devices: (info.gpuDevice ?? []).map((d) => ({ vendorId: `0x${d.vendorId.toString(16).padStart(4, '0')}`, deviceId: `0x${d.deviceId.toString(16)}`, active: d.active })),
    glRenderer: info.auxAttributes?.glRenderer ?? null,
    featureStatus: app.getGPUFeatureStatus(),
  };
}

ipcMain.handle('mapa3d:gpu-report', () => gpuReport());
ipcMain.handle('mapa3d:set-gpu', (_e, pref: unknown) => {
  writePrefs({ gpu: pref === 'integrada' ? 'integrada' : 'auto' });
  app.relaunch();
  app.exit(0);
});
ipcMain.handle('mapa3d:smoke-done', async (_e, webgl: { renderer: string; vendor: string } | null) => {
  if (!SMOKE) return;
  const win = BrowserWindow.getAllWindows()[0];
  if (win) writeFileSync(SMOKE, (await win.webContents.capturePage()).toPNG());
  writeFileSync(SMOKE.replace(/\.png$/i, '') + '.json', JSON.stringify({ ...(await gpuReport()), webgl }, null, 2));
  app.quit();
});

app.whenReady().then(async () => {
  // Remote site: no camera/mic/geolocation/notifications etc.
  const ses = session.fromPartition('persist:paratus');
  ses.setPermissionRequestHandler((_wc, permission, cb) => cb(['clipboard-sanitized-write', 'fullscreen'].includes(permission)));
  if (SMOKE) {
    openDiagnostics();
    return;
  }
  const url = siteUrl();
  if (!url) {
    openDiagnostics();
    return;
  }
  main = new BrowserWindow({
    width: 1440,
    height: 900,
    title: 'Mapa 3D Paratus',
    autoHideMenuBar: true,
    backgroundColor: '#0b0d12',
    webPreferences: { partition: 'persist:paratus', sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  lockDown(main, new URL(url).origin);
  void main.loadURL(url);
  globalShortcut.register('CommandOrControl+Shift+D', () => openDiagnostics());
  console.log('[mapa3d] GPU:', JSON.stringify(await gpuReport()));
});

app.on('window-all-closed', () => app.quit());
app.on('will-quit', () => globalShortcut.unregisterAll());
