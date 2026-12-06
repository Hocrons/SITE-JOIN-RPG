import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkAssetAgainstReport, prefabFromAsset } from '@vtt/world-core';
import { parseAssetManifest } from '@vtt/protocol';
import { inspectGlb } from './asset-inspect.js';

const dir = new URL('../../../assets/reference/gaveteiro-antigo/', import.meta.url);
const glb = new Uint8Array(readFileSync(new URL('model.glb', dir)));
const manifest = JSON.parse(readFileSync(new URL('asset.json', dir), 'utf8'));

/** Rewrites the JSON chunk of a GLB (padded to 4 bytes), keeping the BIN chunk. */
function patchJson(bytes: Uint8Array, mutate: (j: any) => void): Uint8Array {
  const view = new DataView(bytes.buffer, bytes.byteOffset);
  const len = view.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + len)));
  mutate(json);
  let text = JSON.stringify(json);
  while (text.length % 4) text += ' ';
  const jb = new TextEncoder().encode(text);
  const rest = bytes.subarray(20 + len);
  const out = new Uint8Array(20 + jb.length + rest.length);
  const ov = new DataView(out.buffer);
  out.set(bytes.subarray(0, 12));
  ov.setUint32(8, out.length, true);
  ov.setUint32(12, jb.length, true);
  ov.setUint32(16, 0x4e4f534a, true);
  out.set(jb, 20);
  out.set(rest, 20 + jb.length);
  return out;
}

describe('GLB inspection (VTT-040)', () => {
  it('reports the reference cabinet: bounds, part pivots, triangles; the manifest matches it', async () => {
    const r = await inspectGlb(glb);
    if (!r.ok) throw new Error(r.errors.join('; '));
    expect(r.report.bounds).toEqual({ min: [-0.45, 0, -0.225], max: [0.45, 1.2, expect.any(Number)] });
    expect(r.report.nodes.map((n) => n.name)).toEqual(['Gaveteiro', 'Body', 'Door', 'Drawer']);
    expect(r.report.nodes.find((n) => n.name === 'Door')).toMatchObject({ parent: 'Gaveteiro', pivot: [-0.43, 0.44, 0.225] });
    expect(r.report.triangles).toBeGreaterThan(100);
    expect(r.report.sha256).toMatch(/^[0-9a-f]{64}$/);
    const m = parseAssetManifest(manifest);
    if (!m.ok) throw new Error(JSON.stringify(m.issues));
    expect(checkAssetAgainstReport(m.manifest, r.report)).toEqual({ errors: [], warnings: [] });
    expect(prefabFromAsset(m.manifest, 1, r.report).entities).toHaveLength(3);
  });

  it('rejects non-GLB data, external/data URIs, unsupported required extensions and duplicate node names', async () => {
    expect(await inspectGlb(new TextEncoder().encode('{"asset":{"version":"2.0"}}'))).toEqual({ ok: false, errors: [expect.stringContaining('não é um GLB')] });
    const ext = await inspectGlb(patchJson(glb, (j) => (j.buffers[0].uri = '../../../etc/passwd')));
    expect(!ext.ok && ext.errors[0]).toContain('arquivos externos');
    const img = await inspectGlb(patchJson(glb, (j) => (j.images = [{ uri: 'data:image/png;base64,AAAA' }])));
    expect(!img.ok && img.errors[0]).toContain('arquivos externos');
    const draco = await inspectGlb(patchJson(glb, (j) => ((j.extensionsRequired = ['KHR_draco_mesh_compression']), (j.extensionsUsed = ['KHR_draco_mesh_compression']))));
    expect(!draco.ok && draco.errors.join()).toContain('KHR_draco_mesh_compression');
    const dup = await inspectGlb(patchJson(glb, (j) => (j.nodes[2].name = 'Body')));
    expect(!dup.ok && dup.errors.join()).toContain('repetidos');
    const truncated = await inspectGlb(glb.subarray(0, 100));
    expect(truncated.ok).toBe(false);
  });
});
