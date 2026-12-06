/* eslint-disable @typescript-eslint/no-explicit-any */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import type { ServerMessage } from '@vtt/protocol';
import { validateWorld } from '@vtt/world-core';
import { SqliteWorldRepository } from './repository.js';
import { createEmptyWorld, createVttServer, type VttServer } from './server.js';
import { verifyParatusMember } from './paratus-auth.js';

const MESA = '11111111-1111-4111-8111-111111111111';
const OTHER_MESA = '22222222-2222-4222-8222-222222222222';
const PC = '33333333-3333-4333-8333-333333333333';
const GM_UID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const PL_UID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const TOKENS: Record<string, string> = { 'gm-access-token-xxxxxxxx': GM_UID, 'player-access-token-xxxxx': PL_UID };
const MEMBERS: Record<string, { papel: string; personagem_id: string | null; nome_exibicao: string; mesa_id: string }> = {
  [GM_UID]: { papel: 'mestre', personagem_id: null, nome_exibicao: 'Mestre', mesa_id: MESA },
  [PL_UID]: { papel: 'jogador', personagem_id: PC, nome_exibicao: 'Diego', mesa_id: MESA },
};

/** Fake Supabase: /auth/v1/user and /rest/v1/membros, keyed by bearer token. */
const fakeSupabase: typeof fetch = async (input, init) => {
  const url = new URL(String(input));
  const headers = init?.headers as Record<string, string>;
  expect(headers.apikey).toBe('sb_publishable_test');
  const uid = TOKENS[(headers.authorization ?? '').replace('Bearer ', '')];
  if (!uid) return new Response('{}', { status: 401 });
  if (url.pathname === '/auth/v1/user') return Response.json({ id: uid });
  if (url.pathname === '/rest/v1/membros') {
    expect(url.searchParams.get('user_id')).toBe(`eq.${uid}`);
    const m = MEMBERS[uid]!;
    return Response.json(url.searchParams.get('mesa_id') === `eq.${m.mesa_id}` ? [m] : []);
  }
  return new Response('{}', { status: 404 });
};

let dir: string;
let repo: SqliteWorldRepository;
let server: VttServer;
let base: string;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'vtt-paratus-'));
  repo = new SqliteWorldRepository(join(dir, 'db.sqlite'));
  server = createVttServer({ repo, devAuth: false, paratus: { url: 'https://example.supabase.co', anonKey: 'sb_publishable_test', fetch: fakeSupabase }, frameAncestors: ['https://site.example'] });
  base = await server.listen(0);
});
afterEach(async () => {
  await server.close();
  repo.close();
  rmSync(dir, { recursive: true, force: true });
});

const login = (accessToken: string, mesaId = MESA) =>
  fetch(`${base}/api/auth/paratus`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ accessToken, mesaId }) });

describe('Paratus identity bridge', () => {
  it('rejects bad tokens, other mesas and malformed input uniformly', async () => {
    expect((await login('not-a-real-token-xxxxxxxxx')).status).toBe(401);
    expect((await login('gm-access-token-xxxxxxxx', OTHER_MESA)).status).toBe(401);
    expect((await login('gm-access-token-xxxxxxxx', 'nope')).status).toBe(401);
    expect(await verifyParatusMember({ url: 'https://x', anonKey: 'k', fetch: async () => { throw new Error('down'); } }, 'gm-access-token-xxxxxxxx', MESA)).toBeUndefined();
  });

  it('GM login creates the first scene; player joins it with a stable per-character id', async () => {
    const gm = await (await login('gm-access-token-xxxxxxxx')).json() as any;
    expect(gm).toMatchObject({ userId: `paratus-gm:${MESA}`, role: 'gm', name: 'Mestre' });
    expect(gm.scenes).toHaveLength(1);
    const pl = await (await login('player-access-token-xxxxx')).json() as any;
    expect(pl).toMatchObject({ userId: `paratus-pc:${PC}`, role: 'player', personagemId: PC });
    expect(pl.scenes).toEqual(gm.scenes);

    // player cannot create scenes; GM can, and the player is a member of the new one
    const create = (token: string) => fetch(`${base}/api/campaigns/${MESA}/scenes`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Porão' }) });
    expect((await create(pl.token)).status).toBe(404);
    const made = await (await create(gm.token)).json() as any;
    expect(made.name).toBe('Porão');
    const list = await (await fetch(`${base}/api/campaigns/${MESA}/scenes`, { headers: { authorization: `Bearer ${pl.token}` } })).json() as any;
    expect(list.scenes.map((s: { name: string }) => s.name)).toEqual(['Cena 1', 'Porão']);
    expect((await fetch(`${base}/api/campaigns/${OTHER_MESA}/scenes`, { headers: { authorization: `Bearer ${gm.token}` } })).status).toBe(404);

    // the player connects to the new scene as a player
    const ws = new WebSocket(`${base.replace('http', 'ws')}/ws`);
    const welcome = await new Promise<ServerMessage>((resolve, reject) => {
      ws.on('open', () => ws.send(JSON.stringify({ v: 1, type: 'hello', token: pl.token, sceneId: made.sceneId })));
      ws.on('message', (d) => resolve(JSON.parse(String(d))));
      ws.on('error', reject);
    });
    ws.close();
    expect(welcome).toMatchObject({ type: 'welcome', role: 'player', userId: `paratus-pc:${PC}` });
  });

  it('sends frame-ancestors for the site and a valid empty world', async () => {
    const res = await fetch(`${base}/api/health`);
    expect(res.headers.get('content-security-policy')).toBe("frame-ancestors 'self' https://site.example");
    expect(validateWorld(createEmptyWorld('scene-x'))).toEqual([]);
  });
});
