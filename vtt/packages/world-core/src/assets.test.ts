import { describe, expect, it } from 'vitest';
import { checkAssetAgainstReport, prefabFromAsset, type AssetManifestV1, type AssetReport } from './assets.js';
import { instantiatePrefab } from './prefabs.js';
import { validateWorld } from './validate.js';
import { createSampleHouse } from './fixtures/sample-house.js';

const manifest: AssetManifestV1 = {
  format: 'asset.v1',
  id: 'gaveteiro',
  name: 'Gaveteiro',
  category: 'furniture',
  file: 'model.glb',
  dimensions: [0.9, 1.2, 0.45],
  license: { id: 'CC0-1.0', author: 'Ordem VTT' },
  parts: [
    { node: 'Door', name: 'Porta', openable: { motion: 'hinge', axis: [0, 1, 0], openAmount: -1.9 } },
    { node: 'Drawer', name: 'Gaveta', openable: { motion: 'slide', axis: [0, 0, 1], openAmount: 0.3 }, container: { slots: ['inside'] }, lockable: { locked: true } },
  ],
  root: { container: { slots: ['shelf'] } },
};
const report: AssetReport = {
  bytes: 1000,
  sha256: 'x',
  triangles: 300,
  bounds: { min: [-0.45, 0, -0.225], max: [0.45, 1.2, 0.225] },
  nodes: [
    { name: 'Body', parent: null, pivot: [0, 0, 0], size: [0.9, 1.2, 0.45], triangles: 100 },
    { name: 'Door', parent: 'Body', pivot: [-0.44, 0.4, 0.22], size: [0.88, 0.76, 0.02], triangles: 12 },
    { name: 'Drawer', parent: 'Body', pivot: [0, 0.05, 0.2], size: [0.86, 0.3, 0.4], triangles: 60 },
  ],
  textures: [{ name: 'wood', width: 4096, height: 4096 }],
  materials: 2,
  warnings: [],
};

describe('asset.v1 (M4, VTT-040/042)', () => {
  it('checks parts against the GLB nodes and reports budget/scale warnings', () => {
    expect(checkAssetAgainstReport(manifest, report)).toEqual({ errors: [], warnings: ['Textura "wood" 4096×4096 acima de 2048 px.'] });
    const bad: AssetManifestV1 = { ...manifest, dimensions: [90, 120, 45], parts: [{ node: 'Tampa', name: 'Tampa' }, { node: 'Body', name: 'Corpo' }, { node: 'Door', name: 'Porta' }] };
    const r = checkAssetAgainstReport(bad, { ...report, triangles: 25_000 });
    expect(r.errors).toEqual(['Parte "Tampa": o nó "Tampa" não existe no GLB.', 'A parte "Door" está dentro da parte "Body"; partes não podem ser aninhadas.']);
    expect(r.warnings.some((w) => w.includes('escala'))).toBe(true);
    expect(r.warnings.some((w) => w.includes('25000 triângulos'))).toBe(true);
  });

  it('builds a valid prefab: root hides part nodes, parts sit at their pivots with behaviors', () => {
    const prefab = prefabFromAsset(manifest, 3, report);
    const [root, door, drawer] = prefab.entities;
    expect(root!.visual).toEqual({ kind: 'asset', assetId: 'gaveteiro', version: 3, size: [0.9, 1.2, 0.45], exclude: ['Door', 'Drawer'] });
    expect(door!.transform.position).toEqual([-0.44, 0.4, 0.22]);
    expect(door!.components.openable).toEqual({ motion: 'hinge', axis: [0, 1, 0], openAmount: -1.9, isOpen: false });
    expect(drawer!.components).toMatchObject({ container: { slots: ['inside'] }, lockable: { locked: true } });
    // two independent instances in the sample scene stay valid
    const s = createSampleHouse();
    for (const [rootId, x] of [['a1', 1], ['a2', 2]] as const) {
      for (const e of instantiatePrefab(prefab, { rootId, floorId: 'floor-0', position: [x, 0, 0] })) s.entities[e.id] = e;
    }
    expect(validateWorld(s)).toEqual([]);
    expect(s.entities['a2--part-2']!.parentId).toBe('a2');
  });
});
