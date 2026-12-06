import { describe, expect, it } from 'vitest';
import { defaultDataDir, parseLocalConfig, siteLink } from './local-host.js';

describe('local launcher', () => {
  it('validates config.json and refuses secret keys', () => {
    const ok = { siteUrl: 'https://paratus.vercel.app/', supabaseUrl: 'https://x.supabase.co', supabaseKey: 'sb_publishable_0123456789abc' };
    expect(parseLocalConfig(ok)).toEqual({ ...ok, siteUrl: 'https://paratus.vercel.app' });
    expect(parseLocalConfig({ ...ok, siteUrl: 'paratus' })).toMatch(/siteUrl/);
    expect(parseLocalConfig({ ...ok, supabaseKey: 'sb_secret_0123456789abcdefgh' })).toMatch(/PÚBLICA/);
    expect(parseLocalConfig(null)).toMatch(/inválido/);
  });
  it('keeps data per user, outside the package', () => {
    expect(defaultDataDir('win32', { LOCALAPPDATA: 'C:\\Users\\m\\AppData\\Local' })).toContain('ParatusMapa3D');
    expect(defaultDataDir('linux', { XDG_DATA_HOME: '/home/m/.local/share' })).toBe('/home/m/.local/share/paratus-mapa3d');
  });
  it('builds the site link with the tunnel address', () => {
    expect(siteLink('https://s.app', 'https://a-b.trycloudflare.com')).toBe('https://s.app/mapa3d?servidor=https%3A%2F%2Fa-b.trycloudflare.com');
  });
});
