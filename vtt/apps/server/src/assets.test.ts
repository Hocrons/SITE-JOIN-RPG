import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { instantiatePrefab, SAMPLE_USERS, type PrefabV1 } from '@vtt/world-core';
import { SqliteWorldRepository } from './repository.js';
import { createVttServer, SAMPLE_SCENE_ID, seedSampleScene, type VttServer } from './server.js';
import { tinyPng } from './test-utils.js';

const ref = new URL('../../../assets/reference/gaveteiro-antigo/', import.meta.url);
const GLB = readFileSync(new URL('model.glb', ref));
const MANIFEST = JSON.parse(readFileSync(new URL('asset.json', ref), 'utf8'));

let dir: string;
let repo: SqliteWorldRepository;
let server: VttServer;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'vtt-assets-'));
  repo = new SqliteWorldRepository(join(dir, 'vtt.sqlite'));
  seedSampleScene(repo);
  server = createVttServer({ repo, devAuth: true, assetsDir: dir });
});
afterEach(async () => {
  await server.close();
  repo.close();
  rmSync(dir, { recursive: true, force: true });
});

const login = async (userId: string) => ({
  authorization: `Bearer ${(await server.app.inject({ method: 'POST', url: '/api/dev/login', payload: { userId } })).json().token}`,
});

function multipart(manifest: unknown, glb: Buffer, thumb?: Buffer): { payload: Buffer; headers: Record<string, string> } {
  const b = 'vttboundary42';
  const payload = Buffer.concat([
    Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="manifest"\r\n\r\n${typeof manifest === 'string' ? manifest : JSON.stringify(manifest)}\r\n`),
    Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="model"; filename="model.glb"\r\nContent-Type: model/gltf-binary\r\n\r\n`),
    glb,
    ...(thumb ? [Buffer.from(`\r\n--${b}\r\nContent-Disposition: form-data; name="thumbnail"; filename="t.png"\r\nContent-Type: image/png\r\n\r\n`), thumb] : []),
    Buffer.from(`\r\n--${b}--\r\n`),
  ]);
  return { payload, headers: { 'content-type': `multipart/form-data; boundary=${b}` } };
}

const upload = async (headers: Record<string, string>, manifest: unknown, glb = GLB, query = '', thumb?: Buffer) => {
  const m = multipart(manifest, glb, thumb);
  return server.app.inject({ method: 'POST', url: `/api/assets${query}`, headers: { ...headers, ...m.headers }, payload: m.payload });
};

describe('asset library (M4, VTT-040)', () => {
  it('GM validates (dry run), uploads, versions and lists; players and bad input are rejected without storing', async () => {
    const gm = await login(SAMPLE_USERS.gm);
    const b = await login(SAMPLE_USERS.playerB);
    expect((await upload(b, MANIFEST)).statusCode).toBe(403);
    const dry = await upload(gm, MANIFEST, GLB, '?dryRun=1');
    expect(dry.json()).toMatchObject({ dryRun: true, report: { warnings: [] }, prefab: { entities: [{ id: 'root' }, { name: 'Porta' }, { name: 'Gaveta' }] } });
    expect((await server.app.inject({ method: 'GET', url: '/api/assets', headers: gm })).json().assets).toEqual([]);

    const bad = [
      await upload(gm, { ...MANIFEST, file: '../../etc/passwd.glb' }),
      await upload(gm, '{not json'),
      await upload(gm, { ...MANIFEST, parts: [{ node: 'Tampa', name: 'Tampa' }] }),
      await upload(gm, MANIFEST, Buffer.from('not a glb at all, just text')),
    ];
    expect(bad.map((r) => r.statusCode)).toEqual([422, 422, 422, 422]);
    expect(bad.map((r) => r.json().errors[0])).toEqual([
      expect.stringContaining('file: Arquivo deve ser um caminho relativo'),
      'O asset.json não é JSON válido.',
      'Parte "Tampa": o nó "Tampa" não existe no GLB.',
      'Arquivo não é um GLB (glTF 2.0 binário) válido.',
    ]);
    expect(readdirSync(dir).filter((f) => f.endsWith('.glb'))).toEqual([]);

    expect((await upload(gm, MANIFEST)).json()).toMatchObject({ id: 'gaveteiro-antigo', version: 1 });
    expect((await upload(gm, MANIFEST)).json()).toMatchObject({ version: 1 }); // identical re-import reuses the version
    const badThumb = await upload(gm, { ...MANIFEST, name: 'Gaveteiro v2' }, GLB, '', Buffer.from('GIF89a not a png'));
    expect(badThumb.json().errors[0]).toContain('PNG');
    expect((await upload(gm, { ...MANIFEST, name: 'Gaveteiro v2' }, GLB, '', tinyPng(256, 256))).json().version).toBe(2);
    expect((await server.app.inject({ method: 'GET', url: '/api/assets/gaveteiro-antigo/2/thumb.png', headers: gm })).statusCode).toBe(200);
    expect((await server.app.inject({ method: 'GET', url: '/api/assets/gaveteiro-antigo/2/thumb.png', headers: b })).statusCode).toBe(404);
    expect((await server.app.inject({ method: 'GET', url: '/api/assets/gaveteiro-antigo/1/thumb.png', headers: gm })).statusCode).toBe(404);
    expect(readdirSync(dir).filter((f) => f.endsWith('.glb'))).toHaveLength(1); // same bytes, stored once
    expect((await server.app.inject({ method: 'GET', url: '/api/assets', headers: gm })).json().assets).toEqual([
      { id: 'gaveteiro-antigo', name: 'Gaveteiro v2', category: 'furniture', version: 2, triangles: expect.any(Number), warnings: 0, hasThumb: true },
    ]);
    const got = (await server.app.inject({ method: 'GET', url: '/api/assets/gaveteiro-antigo/1', headers: gm })).json();
    expect(got.prefab.entities[0].visual).toMatchObject({ kind: 'asset', assetId: 'gaveteiro-antigo', version: 1 });
    expect((await server.app.inject({ method: 'GET', url: '/api/assets/gaveteiro-antigo/1', headers: b })).statusCode).toBe(404);
  });

  it('serves the GLB to players only while their projection references it (hidden room → uniform 404)', async () => {
    const gm = await login(SAMPLE_USERS.gm);
    const b = await login(SAMPLE_USERS.playerB);
    const res = (await upload(gm, MANIFEST)).json();
    const file = `/api/assets/gaveteiro-antigo/${res.version}/model.glb`;
    const gmFile = await server.app.inject({ method: 'GET', url: file, headers: gm });
    expect(gmFile.statusCode).toBe(200);
    expect(gmFile.headers['cache-control']).toContain('immutable');
    expect(gmFile.rawPayload.equals(GLB)).toBe(true);
    expect((await server.app.inject({ method: 'GET', url: file, headers: b })).statusCode).toBe(404);
    expect((await server.app.inject({ method: 'GET', url: file })).statusCode).toBe(404);

    // Place it in the hidden kitchen: B still cannot download it.
    const url = `/api/scenes/${SAMPLE_SCENE_ID}/manifest`;
    const publishWith = async (regionId: string) => {
      const { manifest, revision } = (await server.app.inject({ method: 'GET', url, headers: gm })).json();
      const prefab = (await server.app.inject({ method: 'GET', url: `/api/assets/gaveteiro-antigo/${res.version}`, headers: gm })).json().prefab as PrefabV1;
      const placed = instantiatePrefab(prefab, { rootId: 'gav-1', floorId: 'floor-0', position: [2, 0, 2], regionId });
      manifest.entities = [...manifest.entities.filter((e: { id: string }) => !e.id.startsWith('gav-1')), ...placed];
      const put = await server.app.inject({ method: 'PUT', url, headers: gm, payload: { manifest, baseRevision: revision } });
      expect(put.statusCode, put.body).toBe(200);
    };
    await publishWith('r-cozinha');
    expect((await server.app.inject({ method: 'GET', url: file, headers: b })).statusCode).toBe(404);
    await publishWith('r-sala');
    expect((await server.app.inject({ method: 'GET', url: file, headers: b })).statusCode).toBe(200);
  });
});
