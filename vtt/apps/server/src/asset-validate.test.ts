import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { validateAssetDir } from './asset-validate.js';
import { optimizeAssetDir } from './asset-optimize.js';
import { createGltfIO } from './gltf-io.js';
import { findToktx } from './ktx2.js';
import { readGlbJson } from '@vtt/world-core';

const REF = fileURLToPath(new URL('../../../assets/reference/gaveteiro-antigo/', import.meta.url));
const tmp: string[] = [];
const copy = () => {
  const d = mkdtempSync(join(tmpdir(), 'vtt-asset-'));
  tmp.push(d);
  cpSync(REF, d, { recursive: true });
  return d;
};
afterEach(() => tmp.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

describe('asset CLI checks (VTT-044)', () => {
  it('accepts the reference package and rejects symlink escapes, missing files and bad manifests', async () => {
    expect(await validateAssetDir(REF)).toMatchObject({ ok: true, report: { warnings: [] } });
    const d = copy();
    symlinkSync('/etc/hostname', join(d, 'evil.glb'));
    const m = JSON.parse(readFileSync(join(d, 'asset.json'), 'utf8'));
    writeFileSync(join(d, 'asset.json'), JSON.stringify({ ...m, file: 'evil.glb' }));
    expect(await validateAssetDir(d)).toMatchObject({ ok: false, errors: [expect.stringContaining('fora da pasta')] });
    writeFileSync(join(d, 'asset.json'), JSON.stringify({ ...m, file: 'nada.glb' }));
    expect(await validateAssetDir(d)).toMatchObject({ ok: false, errors: [expect.stringContaining('não encontrado')] });
    writeFileSync(join(d, 'asset.json'), '{');
    expect((await validateAssetDir(d)).ok).toBe(false);
    expect(await validateAssetDir(join(d, 'nope'))).toMatchObject({ ok: false });
  });

  it('optimizes into a new folder only, keeping part nodes; refuses to overwrite', async () => {
    const src = copy();
    const out = join(src, '..', `${src.split('/').pop()}-opt`);
    tmp.push(out);
    const r = await optimizeAssetDir(src, out, false);
    expect(r).toMatchObject({ ok: true });
    expect(await validateAssetDir(out)).toMatchObject({ ok: true });
    expect((await optimizeAssetDir(src, out, false)).ok).toBe(false); // exists
    expect((await optimizeAssetDir(src, src, true)).ok).toBe(false); // in place
    const dry = await optimizeAssetDir(src, join(src, '..', 'never-written'), true);
    expect(dry).toMatchObject({ ok: true, dryRun: true });
  });

  it('caps oversized textures, compresses geometry with meshopt and keeps every node transform (phase 3)', async () => {
    const src = copy();
    const glb = join(src, JSON.parse(readFileSync(join(src, 'asset.json'), 'utf8')).file as string);
    const io = await createGltfIO();
    const doc = await io.readBinary(new Uint8Array(readFileSync(glb)));
    const sharp = (await import('sharp')).default;
    // noise, not a flat color: prune drops single-color textures
    const noise = Buffer.from(Array.from({ length: 64 * 32 * 3 }, (_, i) => (i * 7919) % 251));
    const png = await sharp(noise, { raw: { width: 64, height: 32, channels: 3 } }).png().toBuffer();
    const big = doc.createTexture('big').setImage(new Uint8Array(png)).setMimeType('image/png');
    const small = doc.createTexture('small').setImage(new Uint8Array(await sharp(png).resize(8, 4).png().toBuffer())).setMimeType('image/png');
    const used = doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives().map((p) => p.getMaterial()!));
    used[0]!.setBaseColorTexture(big).setEmissiveTexture(small);
    writeFileSync(glb, await io.writeBinary(doc));
    const pose = (d: typeof doc) => d.getRoot().listNodes().map((n) => `${n.getName()}:${n.getWorldMatrix().map((x) => x.toFixed(6))}`);
    const before = pose(doc);

    const out = join(src, '..', `${src.split('/').pop()}-opt`);
    tmp.push(out);
    const r = await optimizeAssetDir(src, out, false, { maxTexture: 16 });
    expect(r).toMatchObject({ ok: true, resized: ['big 64→16'] }); // 'small' is within the cap: untouched
    expect(await validateAssetDir(out)).toMatchObject({ ok: true });
    const bytes = new Uint8Array(readFileSync(join(out, 'model.glb')));
    expect(readGlbJson(bytes)?.extensionsRequired).toContain('EXT_meshopt_compression');
    const opt = await io.readBinary(bytes);
    expect(pose(opt)).toEqual(before);
    expect(opt.getRoot().listTextures().map((t) => t.getSize())).toEqual(expect.arrayContaining([[16, 8], [8, 4]]));
  });

  it.skipIf(!findToktx())('converts textures to KTX2 when asked (needs KTX-Software toktx)', async () => {
    const src = copy();
    const glb = join(src, 'model.glb');
    const io = await createGltfIO();
    const doc = await io.readBinary(new Uint8Array(readFileSync(glb)));
    const sharp = (await import('sharp')).default;
    const noise = Buffer.from(Array.from({ length: 64 * 64 * 3 }, (_, i) => (i * 7919) % 251));
    const png = new Uint8Array(await sharp(noise, { raw: { width: 64, height: 64, channels: 3 } }).png().toBuffer());
    const used = doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives().map((p) => p.getMaterial()!));
    used[0]!.setBaseColorTexture(doc.createTexture('col').setImage(png).setMimeType('image/png'));
    const png2 = new Uint8Array(await sharp(png).negate().png().toBuffer()); // different pixels: dedup keeps both
    used[0]!.setNormalTexture(doc.createTexture('nrm').setImage(png2).setMimeType('image/png'));
    writeFileSync(glb, await io.writeBinary(doc));
    const out = join(src, '..', `${src.split('/').pop()}-ktx2`);
    tmp.push(out);
    expect(await optimizeAssetDir(src, out, false, { ktx2: true })).toMatchObject({ ok: true, ktx2: 2 });
    expect(await validateAssetDir(out)).toMatchObject({ ok: true });
    const json = readGlbJson(new Uint8Array(readFileSync(join(out, 'model.glb'))));
    expect(json?.extensionsRequired).toContain('KHR_texture_basisu');
    expect(json?.images?.map((i) => i.mimeType)).toEqual(['image/ktx2', 'image/ktx2']);
  });
});

describe('reference assets (VTT-045)', () => {
  it('every package in assets/reference is valid, warning-free and CC0 with provenance', async () => {
    const { readdirSync } = await import('node:fs');
    const root = fileURLToPath(new URL('../../../assets/reference/', import.meta.url));
    const dirs = readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
    expect(dirs.length).toBeGreaterThanOrEqual(5);
    for (const d of dirs) {
      const r = await validateAssetDir(join(root, d));
      if (!r.ok) throw new Error(`${d}: ${r.errors.join('; ')}`);
      expect(r.report.warnings, d).toEqual([]);
      expect(r.manifest.license, d).toMatchObject({ id: 'CC0-1.0', generator: expect.any(String) });
      expect(r.report.materials, d).toBeLessThanOrEqual(2);
    }
  });
});
