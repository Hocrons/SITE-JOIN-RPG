import type { Role } from '@vtt/world-core';

/**
 * Identity bridge with the Paratus site (Supabase). The browser hands the VTT its Supabase access token; the VTT
 * server asks Supabase who that is (`/auth/v1/user`) and reads the membership row with the *user's own* token
 * (RLS applies, no service key on the VTT server). Mesa = campaign.
 *
 * VTT user ids are per role, not per Supabase user: anonymous Supabase users change per device, while the GM of a
 * mesa and each player character are stable. `paratus-gm:<mesaId>` / `paratus-pc:<personagemId>`.
 */
export interface ParatusConfig {
  url: string;
  anonKey: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

export interface ParatusMember {
  mesaId: string;
  userId: string;
  name: string;
  role: Role;
  personagemId: string | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (s: unknown): s is string => typeof s === 'string' && UUID.test(s);

export const gmUserId = (mesaId: string) => `paratus-gm:${mesaId}`;
export const pcUserId = (personagemId: string) => `paratus-pc:${personagemId}`;
/** External character reference stored on scene characters linked to a Paratus sheet. */
export const PARATUS_SYSTEM = 'paratus';

/** Undefined for any failure (bad token, not a member, Supabase down): callers answer one uniform 401. */
export async function verifyParatusMember(cfg: ParatusConfig, accessToken: unknown, mesaId: unknown): Promise<ParatusMember | undefined> {
  if (typeof accessToken !== 'string' || accessToken.length < 20 || accessToken.length > 8192 || !isUuid(mesaId)) return undefined;
  const doFetch = cfg.fetch ?? fetch;
  const base = cfg.url.replace(/\/+$/, '');
  const headers = { apikey: cfg.anonKey, authorization: `Bearer ${accessToken}` };
  const signal = AbortSignal.timeout(cfg.timeoutMs ?? 5000);
  try {
    const userRes = await doFetch(`${base}/auth/v1/user`, { headers, signal });
    if (!userRes.ok) return undefined;
    const user = (await userRes.json()) as { id?: unknown };
    if (!isUuid(user.id)) return undefined;
    const q = new URLSearchParams({
      select: 'papel,personagem_id,nome_exibicao',
      user_id: `eq.${user.id}`,
      mesa_id: `eq.${mesaId}`,
    });
    const memberRes = await doFetch(`${base}/rest/v1/membros?${q}`, { headers, signal });
    if (!memberRes.ok) return undefined;
    const rows = (await memberRes.json()) as Array<{ papel?: unknown; personagem_id?: unknown; nome_exibicao?: unknown }>;
    const row = Array.isArray(rows) ? rows[0] : undefined;
    if (!row) return undefined;
    const name = typeof row.nome_exibicao === 'string' && row.nome_exibicao.trim() ? row.nome_exibicao.trim().slice(0, 80) : 'Sem nome';
    if (row.papel === 'mestre') return { mesaId, userId: gmUserId(mesaId), name, role: 'gm', personagemId: null };
    if (row.papel === 'jogador' && isUuid(row.personagem_id))
      return { mesaId, userId: pcUserId(row.personagem_id), name, role: 'player', personagemId: row.personagem_id };
    return undefined;
  } catch {
    return undefined;
  }
}
