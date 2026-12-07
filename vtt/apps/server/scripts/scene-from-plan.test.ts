import { describe, expect, it } from 'vitest';
import { prefabFromAsset, validateWorld, type AssetReport } from '@vtt/world-core';
import { buildSceneFromPlan, dressSurfaces } from './scene-from-plan';

const plan = {
  name: 'Sala',
  floors: [{ name: 'Térreo', rooms: [{ name: 'Sala', rect: [0, 0, 6, 4], hidden: false }], walls: [{ points: [[0, 0], [6, 0], [6, 4], [0, 4]], closed: true, exterior: true }], doors: [[3, 4]] }],
};

describe('dressSurfaces (skill cenario-de-imagem)', () => {
  it('lists every floor/wall piece by size and swaps only the available ones, keeping the rules data', () => {
    const state = buildSceneFromPlan(plan);
    const { specs } = dressSurfaces(state, 'casa', () => false);
    expect(specs.some((s) => s.kind === 'piso' && s.id === 'casa-piso-600x10x400' && s.room === 'Sala')).toBe(true);
    expect(specs.filter((s) => s.kind === 'parede').length).toBeGreaterThan(0);
    expect(specs.every((s) => !s.ready)).toBe(true);

    const floorId = 'casa-piso-600x10x400';
    const dressed = dressSurfaces(state, 'casa', (id) => id === floorId);
    const slab = Object.values(dressed.state.entities).find((e) => e.structure?.role === 'floor')!;
    expect(slab.visual).toEqual({ kind: 'asset', assetId: floorId, version: 1, size: [6, 0.1, 4] });
    const before = state.entities[slab.id]!;
    expect(slab.structure).toEqual(before.structure);
    expect(slab.transform).toEqual(before.transform);
    expect(slab.regionId).toBe(before.regionId);
    expect(Object.values(dressed.state.entities).filter((e) => e.structure?.role === 'wall').every((w) => w.visual?.kind === 'procedural')).toBe(true);
    expect(validateWorld(dressed.state)).toEqual([]);
  });
});

describe('contents and locks (skill cenario-de-imagem)', () => {
  const report = (nodes: AssetReport['nodes']): AssetReport => ({ bytes: 1, sha256: 'x', triangles: 10, bounds: { min: [-0.5, 0, -0.3], max: [0.5, 1, 0.3] }, nodes, textures: [], materials: 1, warnings: [] });
  const base = { format: 'asset.v1' as const, file: 'model.glb', license: { id: 'LicenseRef-own', author: 't' } };
  const cabinet = prefabFromAsset(
    {
      ...base,
      id: 'armario',
      name: 'Armário',
      category: 'furniture',
      dimensions: [1, 1, 0.6],
      parts: [
        { node: 'Door', name: 'Porta', openable: { motion: 'hinge', axis: [0, 1, 0], openAmount: -1.9 } },
        { node: 'Drawer', name: 'Gaveta', openable: { motion: 'slide', axis: [0, 0, 1], openAmount: 0.3 }, container: { slots: ['inside'] } },
      ],
      root: { container: { slots: ['inside'], coveredBy: ['Door'] } },
    },
    1,
    report([
      { name: 'Body', parent: null, pivot: [0, 0, 0], size: [1, 1, 0.6], triangles: 5 },
      { name: 'Door', parent: null, pivot: [-0.5, 0, 0.3], size: [1, 0.8, 0.02], triangles: 5 },
      { name: 'Drawer', parent: null, pivot: [0, 0.9, 0.3], size: [0.9, 0.1, 0.5], triangles: 5 },
    ]),
  );
  const item = (id: string) => prefabFromAsset({ ...base, id, name: id, category: 'item', dimensions: [0.1, 0.02, 0.05] }, 1, report([{ name: 'Item', parent: null, pivot: [0, 0, 0], size: [0.1, 0.02, 0.05], triangles: 5 }]));
  const prefabs = new Map([['a/armario', cabinet], ['a/chave', item('chave')], ['a/livro', item('livro')]]);
  const plan = (contents: unknown[], lock?: unknown) => ({
    name: 'Teste',
    center: false,
    floors: [{ name: 'Térreo', rooms: [{ name: 'Sala', rect: [0, 0, 6, 6] }], props: [{ name: 'Armário', at: [2, 2], asset: 'a/armario', contents, ...(lock ? { lock } : {}) }] }],
  });

  it('puts items in the model or in a part, in the part frame, and locks the door with a key kept elsewhere', () => {
    const s = buildSceneFromPlan(
      plan(
        [
          { asset: 'a/livro', at: [0.1, 0.4, 0], name: 'Registro' },
          { asset: 'a/chave', in: 'Drawer', at: [0.2, 0.86, 0.1], id: 'chave-armario' },
        ],
        { part: 'Door', key: 'chave-armario' },
      ),
      'c',
      prefabs,
    );
    expect(validateWorld(s)).toEqual([]);
    const all = Object.values(s.entities);
    const root = all.find((e) => e.name === 'Armário')!;
    const door = all.find((e) => e.name === 'Porta')!;
    const drawer = all.find((e) => e.name === 'Gaveta')!;
    const book = all.find((e) => e.name === 'Registro')!;
    const key = all.find((e) => e.name === 'chave')!;
    expect(root.components.container!.coveredBy).toEqual([door.id]);
    expect(book).toMatchObject({ parentId: root.id, slot: 'inside', transform: { position: [0.1, 0.4, 0] } });
    expect(key).toMatchObject({ parentId: drawer.id, slot: 'inside', transform: { position: [0.2, -0.04, -0.2] } });
    expect(key.components.collectible).toEqual({});
    expect(door.components.lockable).toEqual({ locked: true, keyItemId: key.id });
  });

  it('names the plan item when a part, container or key is missing', () => {
    expect(() => buildSceneFromPlan(plan([{ asset: 'a/livro', in: 'Tampa', at: [0, 0, 0] }]), 'c', prefabs)).toThrow('não tem a parte "Tampa"');
    expect(() => buildSceneFromPlan(plan([{ asset: 'a/livro', in: 'Door', at: [0, 0, 0] }]), 'c', prefabs)).toThrow('"Porta" não guarda objetos');
    expect(() => buildSceneFromPlan(plan([], { key: 'nada' }), 'c', prefabs)).toThrow('nenhum conteúdo com id "nada"');
  });
});
