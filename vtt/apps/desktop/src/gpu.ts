/**
 * Picking the dedicated GPU (docs/decisions — desktop app). Pure helpers: the Electron main process feeds them the
 * filesystem facts and applies the result (relaunch env on Linux, registry preference on Windows).
 */
import { existsSync, readdirSync, readFileSync, readlinkSync } from 'node:fs';
import { basename, join } from 'node:path';

export type GpuPreference = 'auto' | 'integrada';

export interface DrmGpu {
  card: string;
  /** PCI vendor id, e.g. 0x10de (NVIDIA), 0x1002 (AMD), 0x8086 (Intel). */
  vendor: string;
  /** True for the GPU the firmware booted the display with (usually the integrated one on laptops). */
  bootVga: boolean;
  /** Kernel driver: nvidia, nouveau, amdgpu, i915, xe… */
  driver: string;
}

export const VENDOR = { nvidia: '0x10de', amd: '0x1002', intel: '0x8086' } as const;

/** Lists the render GPUs under /sys/class/drm (connector entries like card1-eDP-1 are skipped). */
export function listDrmGpus(root = '/sys/class/drm'): DrmGpu[] {
  let names: string[];
  try {
    names = readdirSync(root).filter((n) => /^card\d+$/.test(n));
  } catch {
    return [];
  }
  const read = (p: string) => {
    try {
      return readFileSync(p, 'utf8').trim();
    } catch {
      return '';
    }
  };
  return names.sort().flatMap((card) => {
    const dev = join(root, card, 'device');
    const vendor = read(join(dev, 'vendor')).toLowerCase();
    if (!vendor) return [];
    let driver = '';
    try {
      driver = basename(readlinkSync(join(dev, 'driver')));
    } catch {
      /* no driver bound */
    }
    return [{ card, vendor, bootVga: read(join(dev, 'boot_vga')) === '1', driver }];
  });
}

export interface LinuxFacts {
  gpus: DrmGpu[];
  /** /proc/driver/nvidia exists (proprietary driver loaded). */
  nvidiaProprietary: boolean;
  /** Path of the NVIDIA EGL vendor file, when installed (Chromium renders through EGL/ANGLE on Linux). */
  nvidiaEglVendorFile?: string;
}

export const NVIDIA_EGL_VENDOR_FILES = ['/usr/share/glvnd/egl_vendor.d/10_nvidia.json', '/etc/glvnd/egl_vendor.d/10_nvidia.json'];

export function readLinuxFacts(): LinuxFacts {
  const egl = NVIDIA_EGL_VENDOR_FILES.find((f) => existsSync(f));
  return { gpus: listDrmGpus(), nvidiaProprietary: existsSync('/proc/driver/nvidia/version'), ...(egl ? { nvidiaEglVendorFile: egl } : {}) };
}

export interface OffloadPlan {
  /** Human-readable reason, for the log and the diagnostics screen (pt-BR). */
  reason: string;
  /** Variables to add to the relaunched process; empty = keep the current GPU. */
  env: Record<string, string>;
}

/**
 * Linux render offload (PRIME): with a secondary (non boot) GPU, NVIDIA's proprietary driver needs the
 * NV offload variables; Mesa drivers (amdgpu, nouveau, i915/xe as secondary) need DRI_PRIME=1.
 */
export function linuxOffloadPlan(f: LinuxFacts, pref: GpuPreference): OffloadPlan {
  if (pref === 'integrada') return { reason: 'Preferência: placa integrada.', env: {} };
  const secondary = f.gpus.filter((g) => !g.bootVga);
  if (f.gpus.length < 2 || secondary.length === 0) return { reason: 'Só uma placa de vídeo encontrada.', env: {} };
  const nvidia = secondary.find((g) => g.vendor === VENDOR.nvidia && g.driver === 'nvidia');
  if (nvidia && f.nvidiaProprietary) {
    const env: Record<string, string> = {
      __NV_PRIME_RENDER_OFFLOAD: '1',
      __GLX_VENDOR_LIBRARY_NAME: 'nvidia',
      __VK_LAYER_NV_optimus: 'NVIDIA_only',
    };
    if (f.nvidiaEglVendorFile) env.__EGL_VENDOR_LIBRARY_FILENAMES = f.nvidiaEglVendorFile;
    return { reason: `Placa dedicada NVIDIA (${nvidia.card}) via PRIME render offload.`, env };
  }
  const mesa = secondary.find((g) => ['amdgpu', 'radeon', 'nouveau', 'i915', 'xe'].includes(g.driver));
  if (mesa) return { reason: `Placa dedicada ${mesa.driver} (${mesa.card}) via DRI_PRIME.`, env: { DRI_PRIME: '1' } };
  return { reason: 'Placa dedicada sem driver compatível carregado; usando a padrão.', env: {} };
}

/**
 * Display backend switch for Chromium on Linux. NVIDIA PRIME offload under a Wayland compositor running on the
 * integrated GPU crashes the GPU process (buffers from the dGPU cannot be imported: eglCreateImage fails), so the
 * offloaded app goes through XWayland; verified on Arch + Wayland + RTX 3060 Mobile. Otherwise Chromium picks.
 */
export function linuxOzoneSwitch(plan: OffloadPlan, env: NodeJS.ProcessEnv): { name: string; value: string } {
  const nvidiaOffload = plan.env.__NV_PRIME_RENDER_OFFLOAD === '1';
  const wayland = env.XDG_SESSION_TYPE === 'wayland' || !!env.WAYLAND_DISPLAY;
  if (nvidiaOffload && wayland && env.DISPLAY) return { name: 'ozone-platform', value: 'x11' };
  return { name: 'ozone-platform-hint', value: 'auto' };
}

/** True when every variable of the plan is already in the environment (avoids relaunch loops). */
export function planApplied(plan: OffloadPlan, env: NodeJS.ProcessEnv): boolean {
  return Object.entries(plan.env).every(([k, v]) => env[k] === v);
}

/** Windows per-app GPU preference (Settings → Display → Graphics), stored per executable path. */
export const WINDOWS_GPU_KEY = 'HKCU\\Software\\Microsoft\\DirectX\\UserGpuPreferences';
export function windowsGpuValue(pref: GpuPreference): string {
  return pref === 'integrada' ? 'GpuPreference=1;' : 'GpuPreference=2;';
}

/** Parses `reg query <key> /v <exe>` output; undefined when the value is missing. */
export function parseRegQuery(out: string, exe: string): string | undefined {
  for (const line of out.split(/\r?\n/)) {
    const i = line.indexOf('REG_SZ');
    if (i < 0) continue;
    if (line.slice(0, i).trim().toLowerCase() === exe.toLowerCase()) return line.slice(i + 'REG_SZ'.length).trim();
  }
  return undefined;
}

/** Best guess of what a WebGL renderer string means, for the diagnostics screen. */
export function describeRenderer(renderer: string): { kind: 'dedicada' | 'integrada' | 'software' | 'desconhecida'; label: string } {
  const r = renderer.toLowerCase();
  if (/swiftshader|llvmpipe|software|softpipe/.test(r)) return { kind: 'software', label: 'Sem aceleração (software)' };
  if (/nvidia|geforce|rtx|gtx|quadro|radeon rx|radeon pro|arc a\d|amd radeon\(tm\) rx/.test(r)) return { kind: 'dedicada', label: 'Placa dedicada' };
  if (/intel|iris|uhd|hd graphics|radeon\(tm\) graphics|vega \d+ graphics|radeon graphics/.test(r)) return { kind: 'integrada', label: 'Placa integrada' };
  return { kind: 'desconhecida', label: 'Placa não identificada' };
}
