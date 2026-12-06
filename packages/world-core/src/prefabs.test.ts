import { describe, expect, it } from 'vitest';
import { applyEdit } from './editing.js';
import { createSampleHouse } from './fixtures/sample-house.js';
import { extractPrefab, instantiatePrefab, type PrefabV1 } from './prefabs.js';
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
});
