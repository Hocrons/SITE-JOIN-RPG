import { randomBytes } from 'node:crypto';
import Fastify, { type FastifyInstance } from 'fastify';
import { WebSocketServer, type WebSocket } from 'ws';
import { MAX_MESSAGE_BYTES, MAX_SCENE_BYTES, parseClientMessage, parsePrefab, parseSceneManifest, WS_PATH, type ServerMessage } from '@vtt/protocol';
import { createSampleHouse, SAMPLE_USERS, worldToManifest } from '@vtt/world-core';
import type { FastifyRequest } from 'fastify';
import type { WorldRepository } from './repository.js';
import { SceneRoom, type RoomConnection } from './room.js';

export interface ServerOptions {
  repo: WorldRepository;
  devAuth: boolean;
  logger?: boolean;
  /** Milliseconds a socket may stay unauthenticated. */
  helloTimeoutMs?: number;
  rateLimit?: { capacity: number; refillPerSecond: number };
}

export interface VttServer {
  app: FastifyInstance;
  listen(port: number, host?: string): Promise<string>;
  close(): Promise<void>;
}

export const SAMPLE_SCENE_ID = 'scene-sample-house';

/** Creates the sample scene and dev users if absent. Idempotent. */
export function seedSampleScene(repo: WorldRepository): void {
  if (repo.loadScene(SAMPLE_SCENE_ID)) return;
  repo.createScene({
    sceneId: SAMPLE_SCENE_ID,
    state: createSampleHouse(),
    members: [
      { userId: SAMPLE_USERS.gm, name: 'Mestre', role: 'gm' },
      { userId: SAMPLE_USERS.playerA, name: 'Jogadora A (Ana)', role: 'player' },
      { userId: SAMPLE_USERS.playerB, name: 'Jogador B (Bruno)', role: 'player' },
    ],
  });
}

class TokenBucket {
  private tokens: number;
  private last = Date.now();
  constructor(private readonly capacity: number, private readonly refillPerSecond: number) {
    this.tokens = capacity;
  }
  take(): boolean {
    const now = Date.now();
    this.tokens = Math.min(this.capacity, this.tokens + ((now - this.last) / 1000) * this.refillPerSecond);
    this.last = now;
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }
}

const IDEMPOTENCY_WINDOW = 200;

export function createVttServer(opts: ServerOptions): VttServer {
  const { repo } = opts;
  const app = Fastify({ logger: opts.logger ?? false, bodyLimit: 16 * 1024 });
  const tokens = new Map<string, string>(); // dev token -> userId (in-memory; restart invalidates)
  const rooms = new Map<string, SceneRoom>();

  const getRoom = (sceneId: string): SceneRoom | undefined => {
    let room = rooms.get(sceneId);
    if (!room) {
      const stored = repo.loadScene(sceneId);
      if (!stored) return undefined;
      room = new SceneRoom(sceneId, repo, stored);
      rooms.set(sceneId, room);
    }
    return room;
  };

  app.get('/api/health', async () => ({ ok: true }));

  /** GM of an existing scene, from the bearer token. Anything else → undefined (callers answer 404 uniformly). */
  const gmRoom = (req: FastifyRequest<{ Params: { sceneId: string } }>): { room: SceneRoom; userId: string } | undefined => {
    const auth = req.headers.authorization ?? '';
    const userId = auth.startsWith('Bearer ') ? tokens.get(auth.slice(7)) : undefined;
    const room = userId ? getRoom(req.params.sceneId) : undefined;
    return userId && room && room.memberOf(userId)?.role === 'gm' ? { room, userId } : undefined;
  };
  const notFound = { error: 'Cena não encontrada.' };

  // Prefab library (VTT-033): per-user, authoring rights = GM of some scene.
  const author = (req: FastifyRequest): string | undefined => {
    const auth = req.headers.authorization ?? '';
    const userId = auth.startsWith('Bearer ') ? tokens.get(auth.slice(7)) : undefined;
    return userId && repo.isGmAnywhere(userId) ? userId : undefined;
  };
  const prefabId = /^[A-Za-z0-9_.:-]{1,128}$/;
  app.get('/api/prefabs', async (req, reply) => {
    const userId = author(req);
    if (!userId) return reply.code(403).send({ error: 'Acesso negado.' });
    return { prefabs: repo.listPrefabs(userId) };
  });
  app.get<{ Params: { id: string } }>('/api/prefabs/:id', async (req, reply) => {
    const userId = author(req);
    if (!userId) return reply.code(403).send({ error: 'Acesso negado.' });
    const prefab = repo.getPrefab(userId, req.params.id);
    return prefab ?? reply.code(404).send({ error: 'Prefab não encontrado.' });
  });
  app.put<{ Params: { id: string } }>('/api/prefabs/:id', { bodyLimit: 512 * 1024 }, async (req, reply) => {
    const userId = author(req);
    if (!userId) return reply.code(403).send({ error: 'Acesso negado.' });
    if (!prefabId.test(req.params.id)) return reply.code(400).send({ error: 'Id inválido.' });
    const parsed = parsePrefab(req.body, req.params.id, 0);
    if (!parsed.ok) return reply.code(422).send({ error: 'Prefab inválido.', issues: parsed.issues });
    const { version: _v, ...rest } = parsed.prefab;
    return { id: req.params.id, version: repo.savePrefab(userId, rest) };
  });
  app.delete<{ Params: { id: string } }>('/api/prefabs/:id', async (req, reply) => {
    const userId = author(req);
    if (!userId) return reply.code(403).send({ error: 'Acesso negado.' });
    return repo.deletePrefab(userId, req.params.id) ? { ok: true } : reply.code(404).send({ error: 'Prefab não encontrado.' });
  });

  // Editor authoring (docs/specs/EDITOR.md). Full state incl. GM data: GM only.
  app.get<{ Params: { sceneId: string } }>('/api/scenes/:sceneId/manifest', async (req, reply) => {
    const ctx = gmRoom(req);
    if (!ctx) return reply.code(404).send(notFound);
    return { revision: ctx.room.revision, manifest: worldToManifest(ctx.room.fullState) };
  });

  app.put<{ Params: { sceneId: string }; Body: { manifest?: unknown; baseRevision?: unknown; force?: unknown } }>(
    '/api/scenes/:sceneId/manifest',
    { bodyLimit: MAX_SCENE_BYTES },
    async (req, reply) => {
      const ctx = gmRoom(req);
      if (!ctx) return reply.code(404).send(notFound);
      const { manifest, baseRevision, force } = req.body ?? {};
      if (typeof baseRevision !== 'number' || (force !== undefined && typeof force !== 'boolean')) {
        return reply.code(400).send({ error: 'Requisição inválida.' });
      }
      const parsed = parseSceneManifest(manifest);
      if (!parsed.ok) return reply.code(422).send({ error: 'Manifesto inválido.', issues: parsed.issues });
      const result = ctx.room.publishState(ctx.userId, parsed.state, baseRevision, force === true);
      if (!result.ok) return reply.code(result.code === 'CONFLICT' ? 409 : 500).send({ error: result.message, revision: ctx.room.revision });
      return { revision: result.revision };
    },
  );

  if (opts.devAuth) {
    app.get('/api/dev/users', async () => ({ users: repo.listUsers(), sceneId: SAMPLE_SCENE_ID }));
    // Dev/E2E only: restores the sample scene (new revision, fresh snapshots to everyone connected) and empties the
    // sample users' prefab libraries, so browser tests start from the same state.
    app.post('/api/dev/reset', async (_req, reply) => {
      const room = getRoom(SAMPLE_SCENE_ID);
      if (!room) return reply.code(404).send({ error: 'Cena não encontrada.' });
      for (const userId of Object.values(SAMPLE_USERS)) for (const p of repo.listPrefabs(userId)) repo.deletePrefab(userId, p.id);
      const result = room.publishState('dev-reset', createSampleHouse(), room.revision, true);
      return result.ok ? { revision: result.revision } : reply.code(500).send({ error: result.message });
    });
    app.post<{ Body: { userId?: unknown } }>('/api/dev/login', async (req, reply) => {
      const userId = typeof req.body?.userId === 'string' ? req.body.userId : '';
      const user = repo.getUser(userId);
      if (!user) return reply.code(404).send({ error: 'Usuário não encontrado.' });
      const token = randomBytes(24).toString('base64url');
      tokens.set(token, user.userId);
      return { token, userId: user.userId, name: user.name };
    });
  }

  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE_BYTES });

  app.server.on('upgrade', (req, socket, head) => {
    const path = (req.url ?? '').split('?')[0];
    if (path !== WS_PATH) {
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  });

  wss.on('connection', (ws: WebSocket) => {
    const conn: RoomConnection = {
      send(message: ServerMessage) {
        if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(message));
      },
    };
    let room: SceneRoom | undefined;
    const recent = new Map<string, ServerMessage>();
    const bucket = new TokenBucket(opts.rateLimit?.capacity ?? 30, opts.rateLimit?.refillPerSecond ?? 15);
    const helloTimer = setTimeout(() => {
      if (!room) ws.close(4001, 'hello timeout');
    }, opts.helloTimeoutMs ?? 10_000);

    ws.on('message', (data, isBinary) => {
      if (isBinary) {
        conn.send({ v: 1, type: 'error', code: 'INVALID', message: 'Mensagens binárias não são aceitas.' });
        return;
      }
      const parsed = parseClientMessage(data.toString());
      if (!parsed.ok) {
        conn.send({ v: 1, type: 'error', code: 'INVALID', message: parsed.error });
        return;
      }
      const msg = parsed.message;

      if (msg.type === 'ping') {
        conn.send({ v: 1, type: 'pong' });
        return;
      }

      if (msg.type === 'hello') {
        if (room) {
          conn.send({ v: 1, type: 'error', code: 'INVALID', message: 'Já autenticado nesta conexão.' });
          return;
        }
        const userId = tokens.get(msg.token);
        const target = userId ? getRoom(msg.sceneId) : undefined;
        const member = userId && target ? target.memberOf(userId) : undefined;
        if (!userId || !target || !member) {
          // Same answer for bad token, unknown scene and non-member: no scene enumeration.
          conn.send({ v: 1, type: 'error', code: 'UNAUTHENTICATED', message: 'Acesso negado à cena.' });
          ws.close(4003, 'unauthorized');
          return;
        }
        clearTimeout(helloTimer);
        room = target;
        room.join(conn, member);
        return;
      }

      // command
      if (!room) {
        conn.send({ v: 1, type: 'error', requestId: msg.requestId, code: 'UNAUTHENTICATED', message: 'Envie hello primeiro.' });
        return;
      }
      const cached = recent.get(msg.requestId);
      if (cached) {
        conn.send(cached);
        return;
      }
      if (!bucket.take()) {
        conn.send({ v: 1, type: 'error', requestId: msg.requestId, code: 'RATE_LIMITED', message: 'Muitos comandos. Aguarde um instante.' });
        return;
      }
      const reply = room.handleCommand(conn, msg.requestId, msg.command);
      recent.set(msg.requestId, reply);
      if (recent.size > IDEMPOTENCY_WINDOW) recent.delete(recent.keys().next().value as string);
      conn.send(reply);
    });

    ws.on('close', () => {
      clearTimeout(helloTimer);
      room?.leave(conn);
    });
    ws.on('error', () => ws.close());
  });

  return {
    app,
    async listen(port: number, host = '127.0.0.1') {
      return app.listen({ port, host });
    },
    async close() {
      for (const client of wss.clients) client.terminate();
      wss.close();
      await app.close();
    },
  };
}
