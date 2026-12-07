import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { describeRenderer, linuxOffloadPlan, linuxOzoneSwitch, listDrmGpus, parseRegQuery, planApplied, VENDOR, windowsGpuValue, type DrmGpu } from './gpu';

const intel: DrmGpu = { card: 'card1', vendor: VENDOR.intel, bootVga: true, driver: 'i915' };
const nvidia: DrmGpu = { card: 'card0', vendor: VENDOR.nvidia, bootVga: false, driver: 'nvidia' };
const amd: DrmGpu = { card: 'card0', vendor: VENDOR.amd, bootVga: false, driver: 'amdgpu' };

describe('dedicated GPU selection (desktop app)', () => {
  it('reads render GPUs from /sys/class/drm and skips connectors', () => {
    const root = mkdtempSync(join(tmpdir(), 'drm-'));
    const card = (name: string, vendor: string, boot: string, driver: string) => {
      mkdirSync(join(root, name, 'device'), { recursive: true });
      writeFileSync(join(root, name, 'device', 'vendor'), `${vendor}\n`);
      writeFileSync(join(root, name, 'device', 'boot_vga'), `${boot}\n`);
      mkdirSync(join(root, 'drivers', driver), { recursive: true });
      symlinkSync(join(root, 'drivers', driver), join(root, name, 'device', 'driver'));
    };
    card('card0', '0x10de', '0', 'nvidia');
    card('card1', '0x8086', '1', 'i915');
    mkdirSync(join(root, 'card1-eDP-1'));
    expect(listDrmGpus(root)).toEqual([
      { card: 'card0', vendor: '0x10de', bootVga: false, driver: 'nvidia' },
      { card: 'card1', vendor: '0x8086', bootVga: true, driver: 'i915' },
    ]);
    expect(listDrmGpus(join(root, 'missing'))).toEqual([]);
  });

  it('plans PRIME offload: NVIDIA proprietary, Mesa dGPU, or nothing', () => {
    const nv = linuxOffloadPlan({ gpus: [nvidia, intel], nvidiaProprietary: true, nvidiaEglVendorFile: '/usr/share/glvnd/egl_vendor.d/10_nvidia.json' }, 'auto');
    expect(nv.env).toEqual({
      __NV_PRIME_RENDER_OFFLOAD: '1',
      __GLX_VENDOR_LIBRARY_NAME: 'nvidia',
      __VK_LAYER_NV_optimus: 'NVIDIA_only',
      __EGL_VENDOR_LIBRARY_FILENAMES: '/usr/share/glvnd/egl_vendor.d/10_nvidia.json',
    });
    expect(linuxOffloadPlan({ gpus: [amd, intel], nvidiaProprietary: false }, 'auto').env).toEqual({ DRI_PRIME: '1' });
    expect(linuxOffloadPlan({ gpus: [{ ...nvidia, driver: 'nouveau' }, intel], nvidiaProprietary: false }, 'auto').env).toEqual({ DRI_PRIME: '1' });
    expect(linuxOffloadPlan({ gpus: [intel], nvidiaProprietary: false }, 'auto').env).toEqual({});
    expect(linuxOffloadPlan({ gpus: [{ ...nvidia, bootVga: true }], nvidiaProprietary: true }, 'auto').env).toEqual({}); // desktop with only a dGPU
    expect(linuxOffloadPlan({ gpus: [nvidia, intel], nvidiaProprietary: true }, 'integrada').env).toEqual({});
    expect(linuxOffloadPlan({ gpus: [{ ...nvidia, driver: '' }, intel], nvidiaProprietary: false }, 'auto').env).toEqual({}); // dGPU off/unbound
  });

  it('NVIDIA offload on Wayland goes through XWayland; everything else lets Chromium pick', () => {
    const nv = { reason: '', env: { __NV_PRIME_RENDER_OFFLOAD: '1' } };
    expect(linuxOzoneSwitch(nv, { XDG_SESSION_TYPE: 'wayland', DISPLAY: ':1' })).toEqual({ name: 'ozone-platform', value: 'x11' });
    expect(linuxOzoneSwitch(nv, { XDG_SESSION_TYPE: 'wayland' })).toEqual({ name: 'ozone-platform-hint', value: 'auto' }); // no XWayland
    expect(linuxOzoneSwitch(nv, { XDG_SESSION_TYPE: 'x11', DISPLAY: ':0' })).toEqual({ name: 'ozone-platform-hint', value: 'auto' });
    expect(linuxOzoneSwitch({ reason: '', env: { DRI_PRIME: '1' } }, { WAYLAND_DISPLAY: 'wayland-1', DISPLAY: ':1' }).value).toBe('auto');
  });

  it('does not relaunch again once the offload variables are set', () => {
    const plan = { reason: '', env: { DRI_PRIME: '1' } };
    expect(planApplied(plan, {})).toBe(false);
    expect(planApplied(plan, { DRI_PRIME: '1' })).toBe(true);
    expect(planApplied({ reason: '', env: {} }, {})).toBe(true);
  });

  it('Windows per-app preference value and reg query parsing', () => {
    expect(windowsGpuValue('auto')).toBe('GpuPreference=2;');
    expect(windowsGpuValue('integrada')).toBe('GpuPreference=1;');
    const exe = 'C:\\Users\\x\\AppData\\Local\\Programs\\Mapa3D\\Mapa3D.exe';
    const out = `\r\nHKEY_CURRENT_USER\\Software\\Microsoft\\DirectX\\UserGpuPreferences\r\n    ${exe}    REG_SZ    GpuPreference=2;\r\n\r\n`;
    expect(parseRegQuery(out, exe)).toBe('GpuPreference=2;');
    expect(parseRegQuery(out, 'C:\\other.exe')).toBeUndefined();
  });

  it('classifies WebGL renderer strings', () => {
    expect(describeRenderer('ANGLE (NVIDIA Corporation, NVIDIA GeForce RTX 3060 Laptop GPU/PCIe/SSE2, OpenGL 4.5)').kind).toBe('dedicada');
    expect(describeRenderer('ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (ADL GT2), OpenGL 4.6)').kind).toBe('integrada');
    expect(describeRenderer('ANGLE (AMD, AMD Radeon RX 6600M (radeonsi, navi23), OpenGL 4.6)').kind).toBe('dedicada');
    expect(describeRenderer('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device), SwiftShader driver)').kind).toBe('software');
  });
});
