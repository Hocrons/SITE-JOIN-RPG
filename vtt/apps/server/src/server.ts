import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import multipart from '@fastify/multipart';
import { WebSocketServer, type WebSocket } from 'ws';
import {
  MAX_ASSET_GLB_BYTES,
  MAX_ASSET_MANIFEST_BYTES,
  MAX_MESSAGE_BYTES,
  MAX_SCENE_BYTES,
  parseAssetManifest,
  parseClientMessage,
  parsePrefab,
  parseSceneManifest,
  WS_PATH,
  type ServerMessage,
} from '@vtt/protocol';
import { checkAssetAgainstReport, createSampleHouse, prefabFromAsset, projectWorld, SAMPLE_USERS, worldToManifest } from '@vtt/world-core';
import { inspectGlb } from './asset-inspect.js';
import { isValidThumbnail, MAX_THUMB_BYTES } from './thumbnail.js';
import type { FastifyRequest } from 'fastify';
import type { WorldRepository } from './repository.js';
import { SceneRoom, type RoomConnection } from './room.js';
import { isUuid, verifyParatusMember, type ParatusConfig } from './paratus-auth.js';
import type { WorldState } from '@vtt/world-core';
import fastifyStatic from '@fastify/static';

export interface ServerOptions {
  repo: WorldRepository;
  devAuth: boolean;
  logger?: boolean;
  /** Milliseconds a socket may stay unauthenticated. */
  helloTimeoutMs?: number;
  rateLimit?: { capacity: number; refillPerSecond: number };
  /** Directory for uploaded GLBs (content-addressed). Without it the asset routes answer 503. */
  assetsDir?: string;
  /** Paratus site identity (Supabase). Without it `/api/auth/paratus` answers 503. */
  paratus?: ParatusConfig;
  /** Built client (apps/client/dist) served at `/`, so one host serves the API, the socket and the page. */
  clientDir?: string;
  /** Origins allowed to embed the client in an iframe (the Paratus site). */
  frameAncestors?: string[];
}

/** New campaign scene: one ground floor, nothing in it; the GM builds it in the editor. */
export function createEmptyWorld(id: string): WorldState {
  return {
    id,
    revision: 1,
    floors: [{ id: 'floor-0', name: 'Térreo', index: 0, elevation: 0, height: 3 }],
    entities: {},
    regions: {},
    settings: { structureConfidential: true, lighting: 'indoor' },
  };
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

  // CORS open on purpose: the site checks whether the GM's map server is on (no data here).
  app.get('/api/health', async (_req, reply) => {
    reply.header('access-control-allow-origin', '*');
    return { ok: true };
  });
  // Public, non-secret: which site origins may embed this client (the hand-off only accepts these).
  app.get('/api/config', async () => ({ siteOrigins: opts.frameAncestors ?? [] }));

  if (opts.frameAncestors?.length) {
    const policy = `frame-ancestors 'self' ${opts.frameAncestors.join(' ')}`;
    app.addHook('onSend', async (_req, reply) => {
      reply.header('content-security-policy', policy);
    });
  }

  // ---- Paratus campaigns (mesa = campaign). Membership always comes from Supabase at login.
  const bearerUser = (req: FastifyRequest): string | undefined => {
    const auth = req.headers.authorization ?? '';
    return auth.startsWith('Bearer ') ? tokens.get(auth.slice(7)) : undefined;
  };
  const createCampaignScene = (campaignId: string, name: string) => {
    const sceneId = `scene-${randomBytes(8).toString('hex')}`;
    repo.createScene({ sceneId, state: createEmptyWorld(sceneId), members: repo.campaignMembers(campaignId), campaignId, name });
    return { sceneId, name };
  };
  app.post<{ Body: { accessToken?: unknown; mesaId?: unknown } }>('/api/auth/paratus', async (req, reply) => {
    if (!opts.paratus) return reply.code(503).send({ error: 'Integração com o site não configurada.' });
    const member = await verifyParatusMember(opts.paratus, req.body?.accessToken, req.body?.mesaId);
    if (!member) return reply.code(401).send({ error: 'Sessão do site inválida ou sem acesso a esta mesa.' });
    const m = { userId: member.userId, name: member.name, role: member.role };
    repo.joinCampaign(member.mesaId, m);
    let scenes = repo.campaignScenes(member.mesaId);
    for (const s of scenes) rooms.get(s.sceneId)?.upsertMember(m);
    if (!scenes.length && member.role === 'gm') scenes = [createCampaignScene(member.mesaId, 'Cena 1')];
    const token = randomBytes(24).toString('base64url');
    tokens.set(token, member.userId);
    return { token, userId: member.userId, name: member.name, role: member.role, personagemId: member.personagemId, scenes };
  });
  app.get<{ Params: { mesaId: string } }>('/api/campaigns/:mesaId/scenes', async (req, reply) => {
    const userId = bearerUser(req);
    if (!userId || !isUuid(req.params.mesaId) || !repo.campaignRole(req.params.mesaId, userId)) return reply.code(404).send({ error: 'Mesa não encontrada.' });
    return { scenes: repo.campaignScenes(req.params.mesaId) };
  });
  app.post<{ Params: { mesaId: string }; Body: { name?: unknown } }>('/api/campaigns/:mesaId/scenes', async (req, reply) => {
    const userId = bearerUser(req);
    if (!userId || !isUuid(req.params.mesaId) || repo.campaignRole(req.params.mesaId, userId) !== 'gm') return reply.code(404).send({ error: 'Mesa não encontrada.' });
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 80) : '';
    if (!name) return reply.code(400).send({ error: 'Dê um nome para a cena.' });
    if (repo.campaignScenes(req.params.mesaId).length >= 100) return reply.code(409).send({ error: 'Limite de cenas atingido.' });
    return createCampaignScene(req.params.mesaId, name);
  });

  if (opts.clientDir && existsSync(opts.clientDir)) {
    void app.register(fastifyStatic, { root: opts.clientDir, index: ['index.html'], wildcard: false });
  }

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
  app.addContentTypeParser('image/png', { parseAs: 'buffer', bodyLimit: MAX_THUMB_BYTES }, (_req, body, done) => done(null, body));
  app.put<{ Params: { id: string } }>('/api/prefabs/:id/thumb', { bodyLimit: MAX_THUMB_BYTES }, async (req, reply) => {
    const userId = author(req);
    if (!userId) return reply.code(403).send({ error: 'Acesso negado.' });
    if (!Buffer.isBuffer(req.body) || !isValidThumbnail(req.body)) return reply.code(422).send({ error: 'A miniatura deve ser PNG de até 512×512 px e 256 KiB.' });
    return repo.setPrefabThumb(userId, req.params.id, req.body) ? { ok: true } : reply.code(404).send({ error: 'Prefab não encontrado.' });
  });
  app.get<{ Params: { id: string } }>('/api/prefabs/:id/thumb.png', async (req, reply) => {
    const userId = author(req);
    const png = userId ? repo.getPrefabThumb(userId, req.params.id) : undefined;
    if (!png) return reply.code(404).send({ error: 'Miniatura não encontrada.' });
    // Prefab thumbnails change with new versions: revalidate instead of caching forever.
    return reply.header('content-type', 'image/png').header('cache-control', 'private, no-cache').send(Buffer.from(png));
  });
  app.delete<{ Params: { id: string } }>('/api/prefabs/:id', async (req, reply) => {
    const userId = author(req);
    if (!userId) return reply.code(403).send({ error: 'Acesso negado.' });
    return repo.deletePrefab(userId, req.params.id) ? { ok: true } : reply.code(404).send({ error: 'Prefab não encontrado.' });
  });

  // Asset library (M4, docs/specs/ASSET_PIPELINE.md): upload/list per GM; files only for owners or viewers whose
  // projection references the asset in a scene that asset owner runs as GM.
  const assetId = /^[a-z0-9][a-z0-9-]{2,63}$/;
  const glbPath = (sha256: string) => join(opts.assetsDir!, `${sha256}.glb`);
  const canReadAsset = (userId: string, id: string, version: number): boolean => {
    const stored = repo.getAssetVersion(id, version);
    if (!stored) return false;
    if (stored.ownerId === userId) return true;
    for (const { sceneId, role } of repo.scenesOf(userId)) {
      const room = getRoom(sceneId);
      if (!room || room.memberOf(stored.ownerId)?.role !== 'gm') continue;
      const view = projectWorld(room.fullState, { userId, role });
      if (Object.values(view.entities).some((e) => e.visual?.kind === 'asset' && e.visual.assetId === id && e.visual.version === version)) return true;
    }
    return false;
  };
  app.register(multipart);
  app.post<{ Querystring: { dryRun?: string } }>('/api/assets', async (req, reply) => {
    const userId = author(req);
    if (!userId) return reply.code(403).send({ error: 'Acesso negado.' });
    if (!opts.assetsDir) return reply.code(503).send({ error: 'Armazenamento de assets não configurado.' });
    if (!req.isMultipart()) return reply.code(400).send({ error: 'Envie multipart com "manifest" (JSON) e "model" (GLB).' });
    let manifestText: string | undefined;
    let bytes: Buffer | undefined;
    let thumb: Buffer | undefined;
    try {
      const limits = { fileSize: MAX_ASSET_GLB_BYTES, files: 2, fields: 1, fieldSize: MAX_ASSET_MANIFEST_BYTES, parts: 3 };
      for await (const part of req.parts({ limits })) {
        if (part.type === 'file') {
          if (part.fieldname === 'model') bytes = await part.toBuffer();
          else if (part.fieldname === 'thumbnail') thumb = await part.toBuffer();
          else part.file.resume();
        } else if (part.fieldname === 'manifest') {
          if (part.valueTruncated) return reply.code(413).send({ error: 'asset.json grande demais (máx. 64 KiB).' });
          manifestText = String(part.value);
        }
      }
    } catch (err) {
      const tooLarge = (err as { code?: string }).code === 'FST_REQ_FILE_TOO_LARGE';
      return reply.code(tooLarge ? 413 : 400).send({ error: tooLarge ? 'GLB grande demais (máx. 32 MiB).' : 'Upload inválido.' });
    }
    if (!manifestText || !bytes) return reply.code(400).send({ error: 'Faltam "manifest" e/ou "model".' });
    if (thumb && !isValidThumbnail(thumb)) return reply.code(422).send({ error: 'Miniatura inválida.', errors: ['A miniatura deve ser PNG de até 512×512 px e 256 KiB.'] });
    let json: unknown;
    try {
      json = JSON.parse(manifestText);
    } catch {
      return reply.code(422).send({ error: 'asset.json inválido.', errors: ['O asset.json não é JSON válido.'] });
    }
    const parsed = parseAssetManifest(json);
    if (!parsed.ok) return reply.code(422).send({ error: 'asset.json inválido.', errors: parsed.issues.map((i) => `${i.path || 'raiz'}: ${i.message}`) });
    const inspected = await inspectGlb(bytes);
    if (!inspected.ok) return reply.code(422).send({ error: 'GLB inválido.', errors: inspected.errors });
    const check = checkAssetAgainstReport(parsed.manifest, inspected.report);
    if (check.errors.length) return reply.code(422).send({ error: 'O asset.json não confere com o GLB.', errors: check.errors });
    const report = { ...inspected.report, warnings: check.warnings };
    const owner = repo.getAssetVersion(parsed.manifest.id, 1)?.ownerId;
    if (owner && owner !== userId) return reply.code(409).send({ error: 'Já existe um asset com esse id de outro autor.' });
    if (req.query.dryRun === '1') return { dryRun: true, report, prefab: prefabFromAsset(parsed.manifest, 1, report) };
    const path = glbPath(report.sha256);
    if (!existsSync(path)) {
      writeFileSync(`${path}.tmp`, bytes);
      renameSync(`${path}.tmp`, path);
    }
    const version = repo.saveAssetVersion(userId, parsed.manifest, report, thumb);
    if (version === undefined) return reply.code(409).send({ error: 'Já existe um asset com esse id de outro autor.' });
    return { id: parsed.manifest.id, version, report };
  });
  app.get('/api/assets', async (req, reply) => {
    const userId = author(req);
    if (!userId) return reply.code(403).send({ error: 'Acesso negado.' });
    return { assets: repo.listAssets(userId) };
  });
  app.get<{ Params: { id: string; version: string } }>('/api/assets/:id/:version', async (req, reply) => {
    const userId = author(req);
    const version = Number(req.params.version);
    const stored = userId && assetId.test(req.params.id) && Number.isInteger(version) ? repo.getAssetVersion(req.params.id, version) : undefined;
    if (!stored || stored.ownerId !== userId) return reply.code(404).send({ error: 'Asset não encontrado.' });
    return { manifest: stored.manifest, report: stored.report, prefab: prefabFromAsset(stored.manifest, version, stored.report) };
  });
  app.get<{ Params: { id: string; version: string } }>('/api/assets/:id/:version/thumb.png', async (req, reply) => {
    const auth = req.headers.authorization ?? '';
    const userId = auth.startsWith('Bearer ') ? tokens.get(auth.slice(7)) : undefined;
    const version = Number(req.params.version);
    const ok = userId && assetId.test(req.params.id) && Number.isInteger(version) && canReadAsset(userId, req.params.id, version);
    const png = ok ? repo.getAssetThumb(req.params.id, version) : undefined;
    if (!png) return reply.code(404).send({ error: 'Miniatura não encontrada.' });
    return reply.header('content-type', 'image/png').header('cache-control', 'private, max-age=31536000, immutable').send(Buffer.from(png));
  });
  app.get<{ Params: { id: string; version: string } }>('/api/assets/:id/:version/model.glb', async (req, reply) => {
    const auth = req.headers.authorization ?? '';
    const userId = auth.startsWith('Bearer ') ? tokens.get(auth.slice(7)) : undefined;
    const version = Number(req.params.version);
    // Uniform 404: an asset the viewer may not see is indistinguishable from a missing one.
    if (!userId || !opts.assetsDir || !assetId.test(req.params.id) || !Number.isInteger(version) || !canReadAsset(userId, req.params.id, version)) {
      return reply.code(404).send({ error: 'Asset não encontrado.' });
    }
    const path = glbPath(repo.getAssetVersion(req.params.id, version)!.report.sha256);
    if (!existsSync(path)) return reply.code(404).send({ error: 'Asset não encontrado.' });
    return reply.header('content-type', 'model/gltf-binary').header('cache-control', 'private, max-age=31536000, immutable').send(readFileSync(path));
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
      for (const userId of Object.values(SAMPLE_USERS)) {
        for (const p of repo.listPrefabs(userId)) repo.deletePrefab(userId, p.id);
        for (const a of repo.listAssets(userId)) repo.deleteAsset(userId, a.id);
      }
      const result = room.publishState('dev-reset', createSampleHouse(), room.revision, true, { resetCombat: true });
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
