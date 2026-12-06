import { describe, expect, it } from 'vitest';
import { applyEdit } from './editing.js';
import { createSampleHouse } from './fixtures/sample-house.js';
import { extractPrefab, instantiatePrefab, updatePrefabInstances, type PrefabV1 } from './prefabs.js';
import { projectWorld } from './projection.js';
import { validateWorld } from './validate.js';

describe('prefabs (VTT-033)', () => {
  it('extracts a subtree and places valid copies with remapped references', () => {
    const s = createSampleHouse();
    const p = extractPrefab(s, 'cabinet-1', { id: 'pf-cab', name: 'Armário', version: 1 }) as PrefabV1;
    expect(typeof p).toBe('object');
    expect(p.entities[0]?.transform.position).toEqual([0, 0, 0]);
    expect(JSON.stringify(p)).not.toContain('regionId');
    const placed = instantiatePrefab(p, { rootId: 'cab-2', floorId: 'floor-1', position: [1, 0, 1] });
    expect(placed.length).toBe(p.entities.length);
    const r = applyEdit(s, { type: 'batch', ops: placed.map((entity) => ({ type: 'addEntity' as const, entity })) });
    if (!r.ok) throw new Error(r.message);
    expect(validateWorld(r.state)).toEqual([]);
    expect(r.state.entities['cab-2']?.prefabRef).toEqual({ id: 'pf-cab', version: 1 });
    expect(placed.every((e) => e.floorId === 'floor-1')).toBe(true);
    const covers = placed.flatMap((e) => e.components.container?.coveredBy ?? []);
    expect(covers.every((c) => c.startsWith('cab-2--'))).toBe(true);
    // twice → distinct ids
    const again = instantiatePrefab(p, { rootId: 'cab-3', floorId: 'floor-0', position: [0, 0, 0] });
    expect(again.some((e) => placed.some((q) => q.id === e.id))).toBe(false);
  });

  it('rejects structure / non-root and hides prefabRef from players', () => {
    const s = createSampleHouse();
    const wallId = Object.values(s.entities).find((e) => e.structure?.role === 'wall')!.id;
    expect(typeof extractPrefab(s, wallId, { id: 'x', name: 'x', version: 1 })).toBe('string');
    expect(typeof extractPrefab(s, 'item-letter', { id: 'x', name: 'x', version: 1 })).toBe('string');
    const p = extractPrefab(s, 'table-sala', { id: 'pf-t', name: 'Mesa', version: 2 }) as PrefabV1;
    const [table] = instantiatePrefab(p, { rootId: 'table-2', floorId: 'floor-0', position: [-2, 0, 1], regionId: 'r-sala' });
    const r = applyEdit(s, { type: 'addEntity', entity: table! });
    if (!r.ok) throw new Error(r.message);
    const forPlayer = projectWorld(r.state, { userId: 'player-a', role: 'player' });
    expect(forPlayer.entities['table-2']).toBeDefined();
    expect(JSON.stringify(forPlayer)).not.toContain('pf-t');
  });

  it('updates older placed instances, keeping overrides and foreign contents (VTT-033b)', () => {
    let s = createSampleHouse();
    const v1 = extractPrefab(s, 'cabinet-1', { id: 'pf-cab', name: 'Armário', version: 1 }) as PrefabV1;
    const place = (rootId: string, x: number) => instantiatePrefab(v1, { rootId, floorId: 'floor-0', position: [x, 0, 2.5], regionId: 'r-sala' });
    let r = applyEdit(s, { type: 'batch', ops: [...place('i1', -4), ...place('i2', -2)].map((entity) => ({ type: 'addEntity' as const, entity })) });
    if (!r.ok) throw new Error(r.message);
    s = r.state;
    // overrides on i1: renamed, rotated, door open; a foreign item put on its shelf part's holder (the drawer, removed in v2)
    s = { ...s, entities: { ...s.entities,
      i1: { ...s.entities['i1']!, name: 'Armário do porão', transform: { ...s.entities['i1']!.transform, rotation: [0, 1, 0] } },
      'i1--cabinet-1-door': { ...s.entities['i1--cabinet-1-door']!, components: { ...s.entities['i1--cabinet-1-door']!.components, openable: { ...s.entities['i1--cabinet-1-door']!.components.openable!, isOpen: true } } },
      'note-x': { ...s.entities['i1--cabinet-1-drawer']!, id: 'note-x', name: 'Bilhete', parentId: 'i1--cabinet-1-drawer', components: {}, slot: 'inside' } } };
    // v2 authored from i2: drawer removed, shelf renamed
    r = applyEdit(s, { type: 'batch', ops: [{ type: 'removeEntity', id: 'i2--cabinet-1-drawer' }, { type: 'updateEntity', id: 'i2--cabinet-1-shelf', patch: { name: 'Prateleira nova' } }] });
    if (!r.ok) throw new Error(r.message);
    s = r.state;
    const v2 = extractPrefab(s, 'i2', { id: 'pf-cab', name: 'Armário', version: 2 }) as PrefabV1;
    expect(v2.entities.some((e) => e.id.includes('--'))).toBe(false); // local ids, not i2--…
    s = { ...s, entities: { ...s.entities, i2: { ...s.entities['i2']!, prefabRef: { id: 'pf-cab', version: 2 } } } };

    const { state, updated } = updatePrefabInstances(s, v2);
    expect(updated).toEqual(['i1']);
    expect(validateWorld(state)).toEqual([]);
    expect(state.entities['i1']).toMatchObject({ name: 'Armário do porão', prefabRef: { version: 2 }, regionId: 'r-sala' });
    expect(state.entities['i1']!.transform.rotation[1]).toBe(1);
    expect(state.entities['i1--cabinet-1-shelf']!.name).toBe('Prateleira nova');
    expect(state.entities['i1--cabinet-1-door']!.components.openable!.isOpen).toBe(true);
    expect(state.entities['i1--cabinet-1-drawer']).toBeUndefined();
    expect(state.entities['note-x']).toMatchObject({ parentId: null, regionId: 'r-sala' });
    expect(state.entities['note-x']!.slot).toBeUndefined();
    expect(updatePrefabInstances(state, v2).updated).toEqual([]);
  });
});
