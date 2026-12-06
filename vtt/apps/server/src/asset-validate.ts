import { readFileSync, realpathSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { MAX_ASSET_GLB_BYTES, MAX_ASSET_MANIFEST_BYTES, parseAssetManifest } from '@vtt/protocol';
import { checkAssetAgainstReport, type AssetManifestV1, type AssetReport } from '@vtt/world-core';
import { inspectGlb } from './asset-inspect.js';

export type DirValidation =
  | { ok: true; manifest: AssetManifestV1; glbPath: string; report: AssetReport }
  | { ok: false; errors: string[]; manifest?: AssetManifestV1; report?: AssetReport };

const inside = (root: string, p: string) => {
  const rel = relative(root, p);
  return rel !== '' && !rel.startsWith('..') && !rel.startsWith(sep) && !rel.includes(`..${sep}`);
};

/**
 * Validates an asset package folder (`asset.json` + GLB) with exactly the server's upload rules (VTT-044). Read-only:
 * never writes or changes the files. The GLB must resolve inside the folder, symlinks included.
 */
export async function validateAssetDir(dir: string): Promise<DirValidation> {
  let root: string;
  try {
    root = realpathSync(resolve(dir));
  } catch {
    return { ok: false, errors: [`Pasta não encontrada: ${dir}`] };
  }
  const manifestPath = join(root, 'asset.json');
  let text: string;
  try {
    if (statSync(manifestPath).size > MAX_ASSET_MANIFEST_BYTES) return { ok: false, errors: ['asset.json grande demais (máx. 64 KiB).'] };
    text = readFileSync(manifestPath, 'utf8');
  } catch {
    return { ok: false, errors: [`Faltou ${manifestPath}.`] };
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (err) {
    return { ok: false, errors: [`asset.json não é JSON válido: ${(err as Error).message}`] };
  }
  const parsed = parseAssetManifest(json);
  if (!parsed.ok) return { ok: false, errors: parsed.issues.map((i) => `${i.path || 'raiz'}: ${i.message}`) };
  const manifest = parsed.manifest;
  let glbPath: string;
  try {
    glbPath = realpathSync(join(root, manifest.file));
  } catch {
    return { ok: false, manifest, errors: [`Arquivo do modelo não encontrado: ${manifest.file}`] };
  }
  if (!inside(root, glbPath)) return { ok: false, manifest, errors: [`O modelo aponta para fora da pasta do asset: ${manifest.file}`] };
  const size = statSync(glbPath).size;
  if (size > MAX_ASSET_GLB_BYTES) return { ok: false, manifest, errors: [`GLB grande demais: ${(size / 2 ** 20).toFixed(1)} MiB (máx. 32 MiB).`] };
  const inspected = await inspectGlb(new Uint8Array(readFileSync(glbPath)));
  if (!inspected.ok) return { ok: false, manifest, errors: inspected.errors };
  const check = checkAssetAgainstReport(manifest, inspected.report);
  const report = { ...inspected.report, warnings: check.warnings };
  return check.errors.length ? { ok: false, manifest, report, errors: check.errors } : { ok: true, manifest, glbPath, report };
}
