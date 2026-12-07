import { describe, expect, it } from 'vitest';
import { applyEdit, createSampleHouse, type EditOp } from '@vtt/world-core';
import { addFloorOp, lampOp, NEW_REGION, openingOp, roomOp, stairsOp, wallOp, type IdFactory } from './build-tools';

const seqIds = (): IdFactory => {
  let n = 0;
  return (p) => `${p}-t${++n}`;
};
const ok = (op: EditOp | string): EditOp => {
  if (typeof op === 'string') throw new Error(op);
  return op;
};

describe('build tools (VTT-032)', () => {
  it('room with new region, exterior wall, then door, each one valid edit', () => {
    const ids = seqIds();
    let s = createSampleHouse();
    const apply = (op: EditOp) => {
      const r = applyEdit(s, op);
      if (!r.ok) throw new Error(r.message);
      s = r.state;
    };
    apply(ok(roomOp(s, 'floor-0', [6, -2], [9, 2], NEW_REGION, ids)));
    const region = Object.values(s.regions).find((r) => r.name.startsWith('Cômodo'));
    expect(region?.revealedTo).toEqual([]);
    apply(ok(wallOp(s, 'floor-0', [6, 2], [9, 2], true, ids)));
    const wall = Object.values(s.entities).find((e) => e.id.startsWith('wall-t'))!;
    expect(wall.structure?.exteriorNormal?.[2]).toBeGreaterThan(0); // +Z side is outside the house
    apply(ok(openingOp(s, wall.id, [7.6, 2.05], 'door', 0.25, ids)));
    expect(s.entities[wall.id]).toBeUndefined();
    expect(Object.keys(s.entities).filter((k) => k.startsWith('door-t')).length).toBe(3);
  });

  it('reports errors instead of ops', () => {
    const s = createSampleHouse();
    expect(typeof wallOp(s, 'nope', [0, 0], [1, 0], false)).toBe('string');
    expect(typeof roomOp(s, 'floor-0', [0, 0], [0.2, 0.2], NEW_REGION)).toBe('string');
    expect(typeof openingOp(s, 'missing', [0, 0], 'door', null)).toBe('string');
  });

  it('adds a floor and stairs inheriting the room region', () => {
    let s = createSampleHouse();
    const { op, floorIndex } = addFloorOp(s, seqIds());
    const r = applyEdit(s, op);
    if (!r.ok) throw new Error(r.message);
    s = r.state;
    expect(floorIndex).toBe(2);
    const st = ok(stairsOp(s, 'floor-0', [-2, -1], [-2, 2], seqIds()));
    const r2 = applyEdit(s, st);
    if (!r2.ok) throw new Error(r2.message);
    const root = Object.values(r2.state.entities).find((e) => e.id.startsWith('stairs-t') && e.parentId === null);
    expect(root?.regionId).toBe('r-sala');
  });

  it('snaps a new wall end onto a nearby existing wall end (corner join)', () => {
    let s = createSampleHouse();
    const r = applyEdit(s, ok(wallOp(s, 'floor-0', [6, -2], [9.3, -2.1], false, seqIds())));
    if (!r.ok) throw new Error(r.message);
    s = r.state;
    const w = Object.values(s.entities).find((e) => e.structure?.ends && e.floorId === 'floor-0')!;
    expect(w.structure!.ends).toEqual([[6, -2], [9.3, -2.1]]);
    const op = ok(wallOp(s, 'floor-0', [9.4, -2.0], [9.3, 1], false, seqIds())) as { type: 'addEntity'; entity: { structure: { ends: unknown } } };
    expect(op.entity.structure.ends).toEqual([[9.3, -2.1], [9.3, 1]]);
  });

  it('ceiling lamp hangs from the floor height, stays switchable and is a valid edit', () => {
    const s = createSampleHouse();
    const { op } = lampOp(s, 'floor-0', [0, 0], seqIds(), { ceiling: true });
    const e = (op as { type: 'addEntity'; entity: import('@vtt/world-core').Entity }).entity;
    const h = s.floors.find((f) => f.id === 'floor-0')!.height;
    expect(e.visual).toMatchObject({ shape: 'pendant', size: [0.45, h, 0.45] });
    expect(e.transform.position[1]).toBe(0);
    expect(e.components.light!.height).toBeCloseTo(h - 0.6);
    expect(e.components.switchable).toEqual({ on: true });
    expect(applyEdit(s, op).ok).toBe(true);
  });
});
