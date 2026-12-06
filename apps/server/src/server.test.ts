import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join as joinPath } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import type { ServerMessage } from '@vtt/protocol';
import { applyDelta, SAMPLE_USERS, type ProjectedWorld, type WorldCommand } from '@vtt/world-core';
import { SqliteWorldRepository } from './repository.js';
import { tinyPng } from './test-utils.js';
import { createVttServer, SAMPLE_SCENE_ID, seedSampleScene, type VttServer } from './server.js';

/** Secrets of the sample scene that player B must never receive in the initial state. */
const SECRETS_FOR_B = ['creature-1', 'Sombra', 'Ataca se a luz', 'item-diary', 'Investigação', 'item-photo', 'counter', 'r-cozinha', 'Quarto trancado', '"gm"'];

class TestClient {
  readonly messages: ServerMessage[] = [];
  readonly raw: string[] = [];
  world: ProjectedWorld | undefined;
  private seq = 0;
  private waiters: Array<() => void> = [];

  private constructor(private readonly ws: WebSocket) {
    ws.on('message', (data) => {
      const text = data.toString();
      this.raw.push(text);
      const msg = JSON.parse(text) as ServerMessage;
      this.messages.push(msg);
      if (msg.type === 'snapshot') this.world = msg.world;
      if (msg.type === 'delta' && this.world) this.world = applyDelta(this.world, msg.delta);
      for (const w of this.waiters.splice(0)) w();
    });
  }

  static async connect(url: string): Promise<TestClient> {
    const ws = new WebSocket(url);
    await new Promise<void>((res, rej) => {
      ws.once('open', () => res());
      ws.once('error', rej);
    });
    return new TestClient(ws);
  }

  send(payload: unknown): void {
    this.ws.send(typeof payload === 'string' ? payload : JSON.stringify(payload));
  }

  hello(token: string, sceneId = SAMPLE_SCENE_ID): Promise<ServerMessage> {
    const since = this.messages.length;
    this.send({ v: 1, type: 'hello', token, sceneId });
    return this.waitFor((m) => m.type === 'snapshot' || m.type === 'error', since);
  }

  command(command: WorldCommand, requestId = `req-${++this.seq}`): Promise<ServerMessage> {
    const since = this.messages.length;
    this.send({ v: 1, type: 'command', requestId, command });
    return this.waitFor((m) => (m.type === 'ack' || m.type === 'error') && m.requestId === requestId, since);
  }

  /** Resolves with the first message at index >= `since` matching `pred` (already received ones included). */
  async waitFor(pred: (m: ServerMessage) => boolean, since = 0, timeoutMs = 2000): Promise<ServerMessage> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const found = this.messages.slice(since).find(pred);
      if (found) return found;
      if (Date.now() > deadline) throw new Error('timeout waiting for message');
      await new Promise<void>((res) => {
        this.waiters.push(res);
        setTimeout(res, 50);
      });
    }
  }

  close(): Promise<void> {
    return new Promise((res) => {
      this.ws.once('close', () => res());
      this.ws.close();
    });
  }
}

let dir: string;
let dbPath: string;
let repo: SqliteWorldRepository;
let server: VttServer;
let wsUrl: string;

async function start(): Promise<void> {
  repo = new SqliteWorldRepository(dbPath);
  seedSampleScene(repo);
  server = createVttServer({ repo, devAuth: true, helloTimeoutMs: 500 });
  const httpUrl = await server.listen(0);
  wsUrl = httpUrl.replace('http', 'ws') + '/ws';
}

async function stop(): Promise<void> {
  await server.close();
  repo.close();
}

async function login(userId: string): Promise<string> {
  const res = await server.app.inject({ method: 'POST', url: '/api/dev/login', payload: { userId } });
  expect(res.statusCode).toBe(200);
  return (res.json() as { token: string }).token;
}

async function joinAs(userId: string): Promise<TestClient> {
  const c = await TestClient.connect(wsUrl);
  const reply = await c.hello(await login(userId));
  expect(reply.type).toBe('snapshot');
  return c;
}

beforeEach(async () => {
  dir = mkdtempSync(joinPath(tmpdir(), 'vtt-test-'));
  dbPath = joinPath(dir, 'vtt.sqlite');
  await start();
});

afterEach(async () => {
  await stop();
  rmSync(dir, { recursive: true, force: true });
});

describe('multiplayer slice (VTT-027)', () => {
  it('scenario 2: player snapshot carries no secrets; GM snapshot does', async () => {
    const b = await joinAs(SAMPLE_USERS.playerB);
    const gm = await joinAs(SAMPLE_USERS.gm);
    const bPayload = b.raw.join('\n');
    for (const s of SECRETS_FOR_B) expect(bPayload.includes(s), `leaked ${s}`).toBe(false);
    expect(gm.raw.join('\n')).toContain('Ataca se a luz');
    await Promise.all([b.close(), gm.close()]);
  });

  it('scenario 1: opening a container streams newly visible contents to all authorized viewers', async () => {
    const a = await joinAs(SAMPLE_USERS.playerA);
    const b = await joinAs(SAMPLE_USERS.playerB);
    expect(b.world?.entities['item-key']).toBeUndefined();

    expect((await a.command({ type: 'open', entityId: 'cabinet-1-door' })).type).toBe('ack');
    await b.waitFor((m) => m.type === 'delta' && m.delta.upserts.some((e) => e.id === 'item-key'));
    expect(b.world?.entities['item-key']).toBeDefined();
    // GM-hidden shelf item stays secret even with the door open
    expect(b.raw.join('\n').includes('item-diary')).toBe(false);
    await Promise.all([a.close(), b.close()]);
  });

  it('scenario 6: simultaneous collect yields exactly one owner; loser gets an error; key leaves B view', async () => {
    const a = await joinAs(SAMPLE_USERS.playerA);
    const b = await joinAs(SAMPLE_USERS.playerB);
    await a.command({ type: 'open', entityId: 'cabinet-1-door' });
    await b.waitFor((m) => m.type === 'delta' && m.delta.upserts.some((e) => e.id === 'item-key'));

    const [ra, rb] = await Promise.all([
      a.command({ type: 'collect', itemId: 'item-key', characterId: 'pc-a' }),
      b.command({ type: 'collect', itemId: 'item-key', characterId: 'pc-b' }),
    ]);
    const outcomes = [ra.type, rb.type].sort();
    expect(outcomes).toEqual(['ack', 'error']);
    const winner = ra.type === 'ack' ? a : b;
    const loser = ra.type === 'ack' ? b : a;
    const winnerPc = ra.type === 'ack' ? 'pc-a' : 'pc-b';
    expect(winner.world?.entities['item-key']?.parentId).toBe(winnerPc);
    await loser.waitFor((m) => m.type === 'delta' && m.delta.removes.includes('item-key'));
    expect(loser.world?.entities['item-key']).toBeUndefined(); // private inventory
    const stored = repo.loadScene(SAMPLE_SCENE_ID)!;
    expect(stored.state.entities['item-key']?.parentId).toBe(winnerPc);
    await Promise.all([a.close(), b.close()]);
  });

  it('scenario 3: players cannot run GM commands; GM reveal reaches players live, re-hide removes', async () => {
    const gm = await joinAs(SAMPLE_USERS.gm);
    const b = await joinAs(SAMPLE_USERS.playerB);
    const denied = await b.command({ type: 'setRegionRevealed', regionId: 'r-cozinha', revealedTo: 'all' });
    expect(denied).toMatchObject({ type: 'error', code: 'FORBIDDEN' });

    await gm.command({ type: 'setRegionRevealed', regionId: 'r-cozinha', revealedTo: 'all' });
    await b.waitFor((m) => m.type === 'delta' && m.delta.upserts.some((e) => e.id === 'item-photo'));
    await gm.command({ type: 'setRegionRevealed', regionId: 'r-cozinha', revealedTo: [] });
    await b.waitFor((m) => m.type === 'delta' && m.delta.removes.includes('item-photo'));
    expect(b.world?.entities['item-photo']).toBeUndefined();
    expect(b.world?.regions['r-cozinha']).toBeUndefined();
    await Promise.all([gm.close(), b.close()]);
  });

  it('VTT-028: walls block, stairs move a character upstairs and out of sight of players without that room', async () => {
    const a = await joinAs(SAMPLE_USERS.playerA);
    const b = await joinAs(SAMPLE_USERS.playerB);
    expect(await a.command({ type: 'move', entityId: 'pc-a', position: [2, 0, -3] })).toMatchObject({ type: 'error', code: 'INVALID' });
    expect((await a.command({ type: 'move', entityId: 'pc-a', position: [-4, 0, 0] })).type).toBe('ack');
    expect((await a.command({ type: 'useStairs', characterId: 'pc-a', stairsId: 'stairs' })).type).toBe('ack');
    expect(a.world?.entities['pc-a']?.floorId).toBe('floor-1');
    await b.waitFor((m) => m.type === 'delta' && m.delta.removes.includes('pc-a'));
    expect(b.world?.entities['pc-a']).toBeUndefined();
    await Promise.all([a.close(), b.close()]);
  });

  it('hidden and missing targets are indistinguishable over the wire', async () => {
    const b = await joinAs(SAMPLE_USERS.playerB);
    const hidden = await b.command({ type: 'open', entityId: 'creature-1' }, 'h1');
    const missing = await b.command({ type: 'open', entityId: 'nope-404' }, 'h2');
    expect({ ...hidden, requestId: '' }).toEqual({ ...missing, requestId: '' });
    await b.close();
  });

  it('reconnect gets the latest permitted state; restart preserves state (persistence)', async () => {
    const gm = await joinAs(SAMPLE_USERS.gm);
    let a = await joinAs(SAMPLE_USERS.playerA);
    await a.close();
    await gm.command({ type: 'setRegionRevealed', regionId: 'r-cozinha', revealedTo: 'all' });
    a = await joinAs(SAMPLE_USERS.playerA);
    expect(a.world?.entities['item-photo']).toBeDefined();
    const revision = a.world?.revision;
    await Promise.all([a.close(), gm.close()]);

    await stop();
    await start(); // same db file
    const a2 = await joinAs(SAMPLE_USERS.playerA);
    expect(a2.world?.revision).toBe(revision);
    expect(a2.world?.entities['item-photo']).toBeDefined();
    await a2.close();
  });

  it('rejects unauthenticated, malformed and non-member access; idempotent request IDs', async () => {
    const c = await TestClient.connect(wsUrl);
    c.send('not json');
    expect(await c.waitFor((m) => m.type === 'error')).toMatchObject({ code: 'INVALID' });
    expect(await c.command({ type: 'open', entityId: 'cabinet-1-door' }, 'x')).toMatchObject({ code: 'UNAUTHENTICATED' });
    expect(await c.hello('f'.repeat(32))).toMatchObject({ type: 'error', code: 'UNAUTHENTICATED' });

    const a = await joinAs(SAMPLE_USERS.playerA);
    const first = await a.command({ type: 'open', entityId: 'cabinet-1-door' }, 'same-id');
    const again = await a.command({ type: 'open', entityId: 'cabinet-1-door' }, 'same-id');
    expect(first).toEqual(again); // replayed ack, not a CONFLICT from re-applying
    expect(repo.loadScene(SAMPLE_SCENE_ID)!.state.revision).toBe(2);
    await a.close();
  });

  it('rate limits command floods', async () => {
    await stop();
    repo = new SqliteWorldRepository(dbPath);
    server = createVttServer({ repo, devAuth: true, rateLimit: { capacity: 3, refillPerSecond: 0.001 } });
    wsUrl = (await server.listen(0)).replace('http', 'ws') + '/ws';
    const a = await joinAs(SAMPLE_USERS.playerA);
    const replies = [];
    for (let i = 0; i < 5; i++) replies.push(await a.command({ type: 'move', entityId: 'pc-a', position: [-3, 0, i * 0.1] }));
    expect(replies.filter((r) => r.type === 'error' && r.code === 'RATE_LIMITED')).toHaveLength(2);
    await a.close();
  });
});

describe('editor manifest endpoints (VTT-034)', () => {
  const url = `/api/scenes/${SAMPLE_SCENE_ID}/manifest`;
  const auth = (token: string) => ({ authorization: `Bearer ${token}` });

  it('only the GM can read or publish; others get a uniform 404', async () => {
    const tb = await login(SAMPLE_USERS.playerB);
    const tgm = await login(SAMPLE_USERS.gm);
    for (const headers of [{}, auth('bogus-token-value'), auth(tb)]) {
      const get = await server.app.inject({ method: 'GET', url, headers });
      expect(get.statusCode).toBe(404);
      expect(get.body).not.toContain('Ataca se a luz');
      const put = await server.app.inject({ method: 'PUT', url, headers, payload: { manifest: {}, baseRevision: 0 } });
      expect(put.statusCode).toBe(404);
    }
    expect((await server.app.inject({ method: 'GET', url: '/api/scenes/nope/manifest', headers: auth(tgm) })).statusCode).toBe(404);
    const ok = await server.app.inject({ method: 'GET', url, headers: auth(tgm) });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().manifest.format).toBe('scene.v1');
  });

  it('publish replaces the scene, persists and sends filtered snapshots; stale base → 409 unless forced', async () => {
    const tgm = await login(SAMPLE_USERS.gm);
    const b = await joinAs(SAMPLE_USERS.playerB);
    const { manifest, revision } = (await server.app.inject({ method: 'GET', url, headers: auth(tgm) })).json();
    const edited = {
      ...manifest,
      entities: manifest.entities.map((e: { id: string; name: string }) => (e.id === 'cabinet-1' ? { ...e, name: 'Armário velho' } : e)),
    };

    const bad = await server.app.inject({ method: 'PUT', url, headers: auth(tgm), payload: { manifest: { ...edited, format: 'x' }, baseRevision: revision } });
    expect(bad.statusCode).toBe(422);

    const since = b.messages.length;
    const put = await server.app.inject({ method: 'PUT', url, headers: auth(tgm), payload: { manifest: edited, baseRevision: revision } });
    expect(put.statusCode).toBe(200);
    expect(put.json().revision).toBe(revision + 1);
    await b.waitFor((m) => m.type === 'snapshot', since);
    expect(b.world?.entities['cabinet-1']?.name).toBe('Armário velho');
    const bPayload = b.raw.slice(since).join('\n');
    for (const s of SECRETS_FOR_B) expect(bPayload.includes(s), `leaked ${s}`).toBe(false);
    expect(repo.loadScene(SAMPLE_SCENE_ID)!.state.entities['cabinet-1']?.name).toBe('Armário velho');

    const stale = await server.app.inject({ method: 'PUT', url, headers: auth(tgm), payload: { manifest: edited, baseRevision: revision } });
    expect(stale.statusCode).toBe(409);
    const forced = await server.app.inject({ method: 'PUT', url, headers: auth(tgm), payload: { manifest: edited, baseRevision: revision, force: true } });
    expect(forced.statusCode).toBe(200);
    await b.close();
  });
});

describe('prefab library (VTT-033)', () => {
  it('GM saves, lists, versions, fetches and deletes own prefabs; players are denied', async () => {
    const { extractPrefab, createSampleHouse } = await import('@vtt/world-core');
    const p = extractPrefab(createSampleHouse(), 'cabinet-1', { id: 'x', name: 'Armário', version: 1 });
    if (typeof p === 'string') throw new Error(p);
    const tgm = await login(SAMPLE_USERS.gm);
    const tb = await login(SAMPLE_USERS.playerB);
    const h = (tok: string) => ({ authorization: `Bearer ${tok}` });
    const body = { name: 'Armário', entities: p.entities };

    expect((await server.app.inject({ method: 'PUT', url: '/api/prefabs/pf-cab', headers: h(tb), payload: body })).statusCode).toBe(403);
    expect((await server.app.inject({ method: 'GET', url: '/api/prefabs', headers: h(tb) })).statusCode).toBe(403);
    const v1 = await server.app.inject({ method: 'PUT', url: '/api/prefabs/pf-cab', headers: h(tgm), payload: body });
    expect(v1.json()).toEqual({ id: 'pf-cab', version: 1 });
    const v2 = await server.app.inject({ method: 'PUT', url: '/api/prefabs/pf-cab', headers: h(tgm), payload: { ...body, name: 'Armário 2' } });
    expect(v2.json().version).toBe(2);
    const bad = await server.app.inject({ method: 'PUT', url: '/api/prefabs/pf-bad', headers: h(tgm), payload: { name: 'x', entities: p.entities.slice(1) } });
    expect(bad.statusCode).toBe(422);
    const list = (await server.app.inject({ method: 'GET', url: '/api/prefabs', headers: h(tgm) })).json();
    expect(list.prefabs).toEqual([{ id: 'pf-cab', name: 'Armário 2', version: 2, entityCount: p.entities.length, hasThumb: false }]);
    // Thumbnail: strict PNG only, owner only.
    const png = tinyPng(64, 48);
    const putThumb = (body: Buffer, tok = tgm) =>
      server.app.inject({ method: 'PUT', url: '/api/prefabs/pf-cab/thumb', headers: { ...h(tok), 'content-type': 'image/png' }, payload: body });
    expect((await putThumb(png, tb)).statusCode).toBe(403);
    expect((await putThumb(Buffer.from('<svg onload=alert(1)>'))).statusCode).toBe(422);
    expect((await putThumb(tinyPng(2000, 10))).statusCode).toBe(422);
    expect((await putThumb(png)).statusCode).toBe(200);
    const got0 = await server.app.inject({ method: 'GET', url: '/api/prefabs/pf-cab/thumb.png', headers: h(tgm) });
    expect(got0.headers['content-type']).toBe('image/png');
    expect(got0.rawPayload.equals(png)).toBe(true);
    expect((await server.app.inject({ method: 'GET', url: '/api/prefabs', headers: h(tgm) })).json().prefabs[0].hasThumb).toBe(true);
    const got = (await server.app.inject({ method: 'GET', url: '/api/prefabs/pf-cab', headers: h(tgm) })).json();
    expect(got.version).toBe(2);
    expect((await server.app.inject({ method: 'DELETE', url: '/api/prefabs/pf-cab', headers: h(tgm) })).statusCode).toBe(200);
    expect((await server.app.inject({ method: 'GET', url: '/api/prefabs/pf-cab', headers: h(tgm) })).statusCode).toBe(404);
  });
});

describe('dev reset (E2E support)', () => {
  it('restores the sample scene with a newer revision', async () => {
    const tgm = await login(SAMPLE_USERS.gm);
    const gm = await joinAs(SAMPLE_USERS.gm);
    await gm.command({ type: 'open', entityId: 'cabinet-1-door' });
    const since = gm.messages.length;
    const res = await server.app.inject({ method: 'POST', url: '/api/dev/reset' });
    expect(res.statusCode).toBe(200);
    await gm.waitFor((m) => m.type === 'snapshot', since);
    expect(gm.world?.entities['cabinet-1-door']?.components.openable?.isOpen).toBe(false);
    expect(gm.world?.revision).toBe(res.json().revision);
    void tgm;
    await gm.close();
  });
});
