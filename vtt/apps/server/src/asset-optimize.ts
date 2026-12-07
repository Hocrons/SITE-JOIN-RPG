import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ImageUtils, type Document } from '@gltf-transform/core';
import { EXTMeshoptCompression } from '@gltf-transform/extensions';
import { compressTexture, dedup, prune, reorder, weld } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import type { AssetCategory } from '@vtt/world-core';
import { createGltfIO } from './gltf-io.js';
import { findToktx, texturesToKtx2 } from './ktx2.js';
import { validateAssetDir } from './asset-validate.js';
import { inspectGlb } from './asset-inspect.js';

export type OptimizeResult =
  | {
      ok: true;
      dryRun: boolean;
      out: string;
      before: { bytes: number; triangles: number };
      after: { bytes: number; triangles: number };
      /** Textures shrunk to the cap (name and new size). */
      resized: string[];
      /** Textures converted to KTX2. */
      ktx2: number;
    }
  | { ok: false; errors: string[] };

/**
 * Largest texture side per category (desktop plan phase 3). Every texture is uploaded uncompressed to the GPU
 * (RGBA + mipmaps: a 4096² map takes ~90 MB, a 2048² ~22 MB): on integrated GPUs that memory is system RAM.
 */
export const TEXTURE_CAP_PX: Record<AssetCategory, number> = {
  item: 512,
  prop: 1024,
  furniture: 1024,
  character: 1024,
  creature: 1024,
  environment: 1024,
  architecture: 2048,
};

export interface OptimizeOptions {
  /** Texture side cap in px; default by category (TEXTURE_CAP_PX); `false` keeps every texture as is. */
  maxTexture?: number | false;
  /** Lossless meshopt geometry compression (EXT_meshopt_compression); default true. */
  meshopt?: boolean;
  /** GPU-compressed KTX2 textures (needs KTX-Software `toktx`, see ktx2.ts); default false. */
  ktx2?: boolean;
}

async function shrinkTextures(doc: Document, cap: number): Promise<string[]> {
  const sharp = (await import('sharp')).default; // native: CLI only, never loaded by the server
  const done: string[] = [];
  for (const tex of doc.getRoot().listTextures()) {
    const size = tex.getSize() ?? ImageUtils.getSize(tex.getImage()!, tex.getMimeType());
    if (!size || Math.max(...size) <= cap) continue; // within the cap: never re-encoded (no quality loss)
    await compressTexture(tex, { encoder: sharp, resize: [cap, cap], quality: 90 });
    const now = tex.getSize()!;
    done.push(`${tex.getName() || '?'} ${size[0]}→${now[0]}`);
  }
  return done;
}

/**
 * Cleanup (dedup, weld, prune keeping named leaves) of a valid asset package into a NEW folder (VTT-044), plus
 * textures capped by category and lossless meshopt geometry (phase 3). Node transforms are never touched (part
 * pivots stay exact). The source is never modified; an existing output folder is refused; `dryRun` writes nothing.
 */
export async function optimizeAssetDir(src: string, out: string, dryRun: boolean, opts: OptimizeOptions = {}): Promise<OptimizeResult> {
  const from = resolve(src);
  const to = resolve(out);
  if (to === from || to.startsWith(`${from}/`)) return { ok: false, errors: ['A saída precisa ser outra pasta, fora da original.'] };
  if (existsSync(to)) return { ok: false, errors: [`A pasta de saída já existe: ${to}`] };
  const v = await validateAssetDir(from);
  if (!v.ok) return { ok: false, errors: ['O asset de origem não é válido:', ...v.errors] };
  const io = await createGltfIO();
  const doc = await io.readBinary(new Uint8Array(readFileSync(v.glbPath)));
  await doc.transform(dedup(), weld(), prune({ keepLeaves: true, keepAttributes: false }));
  const cap = opts.maxTexture ?? TEXTURE_CAP_PX[v.manifest.category as AssetCategory] ?? 2048;
  const resized = cap === false ? [] : await shrinkTextures(doc, cap);
  let ktx2 = 0;
  if (opts.ktx2) {
    const tool = findToktx();
    if (!tool) return { ok: false, errors: ['KTX2 pedido, mas o toktx (KTX-Software) não foi encontrado. Instale ou defina VTT_TOKTX.'] };
    ktx2 = await texturesToKtx2(doc, tool);
  }
  if (opts.meshopt !== false) {
    await doc.transform(reorder({ encoder: MeshoptEncoder }));
    doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  }
  const bytes = await io.writeBinary(doc);
  const after = await inspectGlb(bytes);
  if (!after.ok) return { ok: false, errors: ['A otimização gerou um GLB inválido:', ...after.errors] };
  const missing = (v.manifest.parts ?? []).filter((p) => !after.report.nodes.some((n) => n.name === p.node));
  if (missing.length) return { ok: false, errors: [`A otimização removeria peças: ${missing.map((p) => p.node).join(', ')}`] };
  if (!dryRun) {
    mkdirSync(to, { recursive: true });
    writeFileSync(join(to, 'asset.json'), `${JSON.stringify({ ...v.manifest, file: 'model.glb' }, null, 2)}\n`);
    writeFileSync(join(to, 'model.glb'), bytes);
  }
  return {
    ok: true,
    dryRun,
    out: to,
    before: { bytes: v.report.bytes, triangles: v.report.triangles },
    after: { bytes: bytes.byteLength, triangles: after.report.triangles },
    resized,
    ktx2,
  };
}
