import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { validateAssetDir } from './asset-validate.js';
import { optimizeAssetDir } from './asset-optimize.js';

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
