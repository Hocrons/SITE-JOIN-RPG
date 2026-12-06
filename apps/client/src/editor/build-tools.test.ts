import { describe, expect, it } from 'vitest';
import { applyEdit, createSampleHouse, type EditOp } from '@vtt/world-core';
import { NEW_REGION, openingOp, roomOp, wallOp, type IdFactory } from './build-tools';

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
});
