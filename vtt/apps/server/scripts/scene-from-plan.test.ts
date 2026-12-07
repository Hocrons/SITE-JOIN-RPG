import { describe, expect, it } from 'vitest';
import { validateWorld } from '@vtt/world-core';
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
