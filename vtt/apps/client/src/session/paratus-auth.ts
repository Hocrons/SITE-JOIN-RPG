/**
 * Paratus site hand-off (embed mode, `?paratus`). The site opens this client in an iframe and posts the player's
 * Supabase access token and mesa id; the VTT server checks them with Supabase and returns a VTT session token.
 * Messages are accepted only from the origins configured at build time (VITE_PARATUS_ORIGINS, comma-separated).
 * The access token stays in memory (never in storage or the URL).
 */
import { parseCombat, parseSheets, setSheets, setSiteCombat } from './paratus-sheets';

export const PARATUS_MODE = typeof location !== 'undefined' && new URLSearchParams(location.search).has('paratus');

export interface ParatusLogin {
  token: string;
  userId: string;
  name: string;
  role: 'gm' | 'player';
  personagemId: string | null;
  scenes: Array<{ sceneId: string; name: string }>;
}

interface Handoff {
  accessToken: string;
  mesaId: string;
}

/** Build-time default; replaced by the server's `/api/config` (the GM's local server knows the site address). */
let ORIGINS = String(import.meta.env.VITE_PARATUS_ORIGINS ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

let handoff: Handoff | null = null;
const waiters: Array<(h: Handoff) => void> = [];

export function isAllowedOrigin(origin: string, allowed?: string[]): boolean {
  return (allowed ?? ORIGINS).includes(origin);
}

/** Parses a hand-off message; anything else (wrong shape, oversized) is ignored. */
export function parseHandoff(data: unknown): Handoff | null {
  if (!data || typeof data !== 'object') return null;
  const d = data as Record<string, unknown>;
  if (d.type !== 'paratus-vtt-auth') return null;
  if (typeof d.accessToken !== 'string' || d.accessToken.length > 8192 || typeof d.mesaId !== 'string' || d.mesaId.length > 64) return null;
  return { accessToken: d.accessToken, mesaId: d.mesaId };
}

if (PARATUS_MODE && typeof window !== 'undefined') {
  window.addEventListener('message', (e: MessageEvent) => {
    if (!isAllowedOrigin(e.origin)) return;
    const sheets = parseSheets(e.data);
    if (sheets) {
      setSheets(sheets);
      return;
    }
    const combat = parseCombat(e.data);
    if (combat) {
      setSiteCombat(combat);
      return;
    }
    const h = parseHandoff(e.data);
    if (!h) return;
    handoff = h;
    for (const w of waiters.splice(0)) w(h);
  });
  const announce = () => {
    if (window.parent !== window) for (const o of ORIGINS) window.parent.postMessage({ type: 'paratus-vtt-ready' }, o);
  };
  fetch('/api/config')
    .then((r) => (r.ok ? (r.json() as Promise<{ siteOrigins?: unknown }>) : null))
    .then((c) => {
      if (c && Array.isArray(c.siteOrigins) && c.siteOrigins.length) ORIGINS = c.siteOrigins.filter((o): o is string => typeof o === 'string');
    })
    .catch(() => undefined)
    .finally(announce);
}

const waitHandoff = (): Promise<Handoff> => (handoff ? Promise.resolve(handoff) : new Promise((resolve) => waiters.push(resolve)));

export const notEmbeddedHint = (): string | undefined =>
  window.parent === window ? 'Abra o mapa 3D pelo site da mesa (Mesa → Mapa 3D).' : undefined;

/** Exchanges the latest site session for a VTT token (called again after a server restart). */
export async function paratusLogin(): Promise<ParatusLogin> {
  const h = await waitHandoff();
  const res = await fetch('/api/auth/paratus', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(h),
  });
  if (!res.ok) throw new Error(res.status === 401 ? 'Sua sessão do site não dá acesso a esta mesa.' : `Login falhou (${res.status})`);
  return (await res.json()) as ParatusLogin;
}

export async function createCampaignScene(token: string, mesaId: string, name: string): Promise<{ sceneId: string; name: string }> {
  const res = await fetch(`/api/campaigns/${encodeURIComponent(mesaId)}/scenes`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? `HTTP ${res.status}`);
  return (await res.json()) as { sceneId: string; name: string };
}

export const currentMesaId = (): string | null => handoff?.mesaId ?? null;
