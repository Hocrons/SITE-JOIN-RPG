import { describe, expect, it } from 'vitest';
import { applyEdit, type EditOp } from './editing.js';
import { createSampleHouse } from './fixtures/sample-house.js';
import { manifestToWorld, worldToManifest } from './manifest.js';
import type { WorldState } from './model.js';
import { validateWorld } from './validate.js';

function edit(state: WorldState, op: EditOp): WorldState {
  const r = applyEdit(state, op);
  if (!r.ok) throw new Error(r.message);
  return r.state;
}

describe('applyEdit', () => {
  it('updates transform immutably', () => {
    const s = createSampleHouse();
    const before = JSON.stringify(s);
    const next = edit(s, { type: 'updateEntity', id: 'cabinet-1', patch: { name: 'Armário', transform: { position: [1, 0, 1], rotation: [0, 1, 0], scale: [1, 1, 1] } } });
    expect(next.entities['cabinet-1']?.name).toBe('Armário');
    expect(next.entities['cabinet-1']?.transform.position).toEqual([1, 0, 1]);
    expect(JSON.stringify(s)).toBe(before);
  });

  it('removes subtree and cleans dangling references', () => {
    const s = createSampleHouse();
    const next = edit(s, { type: 'removeEntity', id: 'cabinet-1' });
    expect(next.entities['cabinet-1']).toBeUndefined();
    expect(next.entities['item-letter']).toBeUndefined();
    expect(Object.values(next.entities).some((e) => e.parentId === 'cabinet-1')).toBe(false);
    const removedKey = edit(s, { type: 'removeEntity', id: 'item-key' });
    expect(JSON.stringify(removedKey.entities)).not.toContain('"keyItemId":"item-key"');
    expect(validateWorld(removedKey)).toEqual([]);
  });

  it('duplicates subtree with remapped ids and covers', () => {
    const s = createSampleHouse();
    const next = edit(s, { type: 'duplicateEntity', id: 'cabinet-1', newId: 'cabinet-2' });
    const copies = Object.values(next.entities).filter((e) => e.id.startsWith('cabinet-2'));
    const originals = Object.values(s.entities).filter((e) => {
      let cur: string | null = e.id;
      while (cur) { if (cur === 'cabinet-1') return true; cur = s.entities[cur]?.parentId ?? null; }
      return false;
    });
    expect(copies.length).toBe(originals.length);
    expect(next.entities['cabinet-2']?.transform.position[0]).toBeGreaterThan(s.entities['cabinet-1']!.transform.position[0] + 0.5);
    expect(JSON.stringify(copies)).not.toMatch(/"coveredBy":\["(?!cabinet-2)/);
  });

  it('rejects edits that break integrity and leaves state unchanged', () => {
    const s = createSampleHouse();
    const r = applyEdit(s, { type: 'updateEntity', id: 'cabinet-1', patch: { floorId: 'nope' } });
    expect(r.ok).toBe(false);
    expect(applyEdit(s, { type: 'addEntity', entity: s.entities['cabinet-1']! }).ok).toBe(false);
    expect(applyEdit(s, { type: 'removeEntity', id: 'missing' }).ok).toBe(false);
  });
});

describe('region/floor edits', () => {
  it('renames regions and floors immutably', () => {
    const s = createSampleHouse();
    const next = edit(s, { type: 'batch', ops: [
      { type: 'updateRegion', id: 'r-sala', patch: { name: 'Sala principal' } },
      { type: 'updateFloor', id: 'floor-0', patch: { name: 'Térreo (novo)' } },
    ] });
    expect(next.regions['r-sala']?.name).toBe('Sala principal');
    expect(next.floors.find((f) => f.id === 'floor-0')?.name).toBe('Térreo (novo)');
    expect(s.regions['r-sala']?.name).toBe('Sala de estar');
    expect(applyEdit(s, { type: 'updateRegion', id: 'nope', patch: {} }).ok).toBe(false);
  });
});

describe('scene.v1 manifest', () => {
  it('round-trips world state', () => {
    const s = createSampleHouse();
    const back = manifestToWorld(worldToManifest(s), s.revision);
    expect(back).toEqual(s);
  });
});
