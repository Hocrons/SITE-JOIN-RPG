import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { dedup, prune, weld } from '@gltf-transform/functions';
import { validateAssetDir } from './asset-validate.js';
import { inspectGlb } from './asset-inspect.js';

export type OptimizeResult =
  | { ok: true; dryRun: boolean; out: string; before: { bytes: number; triangles: number }; after: { bytes: number; triangles: number } }
  | { ok: false; errors: string[] };

/**
 * Lossless cleanup (dedup, weld, prune keeping named leaves) of a valid asset package into a NEW folder (VTT-044).
 * The source is never modified; an existing output folder is refused; `dryRun` reports sizes without writing.
 */
export async function optimizeAssetDir(src: string, out: string, dryRun: boolean): Promise<OptimizeResult> {
  const from = resolve(src);
  const to = resolve(out);
  if (to === from || to.startsWith(`${from}/`)) return { ok: false, errors: ['A saída precisa ser outra pasta, fora da original.'] };
  if (existsSync(to)) return { ok: false, errors: [`A pasta de saída já existe: ${to}`] };
  const v = await validateAssetDir(from);
  if (!v.ok) return { ok: false, errors: ['O asset de origem não é válido:', ...v.errors] };
  const io = new NodeIO();
  const doc = await io.readBinary(new Uint8Array(readFileSync(v.glbPath)));
  await doc.transform(dedup(), weld(), prune({ keepLeaves: true, keepAttributes: false }));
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
  };
}
