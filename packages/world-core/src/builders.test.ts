import { describe, expect, it } from 'vitest';
import { regionAt, alongWall, buildFloorSlab, buildWall, cutOpening, DOOR_HEIGHT, outwardNormal } from './builders.js';
import { applyEdit } from './editing.js';
import { createSampleHouse } from './fixtures/sample-house.js';
import type { Entity } from './model.js';
import { projectWorld } from './projection.js';
import { validateWorld } from './validate.js';

const asEntity = (e: Entity | string): Entity => {
  if (typeof e === 'string') throw new Error(e);
  return e;
};

describe('structure builders (VTT-032)', () => {
  it('builds a wall of any angle centered between the points', () => {
    const w = asEntity(buildWall('w', 'floor-0', [0, 0], [3, 4], { height: 3 }));
    expect(w.visual).toMatchObject({ size: [5, 3, 0.15] });
    expect(w.transform.position).toEqual([1.5, 0, 2]);
    // local +X of the wall maps back onto B
    expect(alongWall(w, [3, 4])).toBeCloseTo(2.5);
    expect(typeof buildWall('w', 'floor-0', [0, 0], [0.1, 0], { height: 3 })).toBe('string');
  });

  it('outward normal points away from the center', () => {
    expect(outwardNormal([-2, 3], [2, 3], [0, 0])).toEqual([0, 0, 1]);
    expect(outwardNormal([2, 3], [-2, 3], [0, 0])).toEqual([0, 0, 1]);
    expect(outwardNormal([-3, -2], [-3, 2], [0, 0])).toEqual([-1, 0, 0]);
  });

  it('cuts a door: two sides + lintel, total length preserved', () => {
    const w = asEntity(buildWall('w', 'floor-0', [0, 0], [4, 0], { height: 3 }));
    const pieces = cutOpening(w, 0.5, 'door', (i) => `w-${i}`);
    if (typeof pieces === 'string') throw new Error(pieces);
    expect(pieces).toHaveLength(3);
    const full = pieces.filter((p) => p.transform.position[1] === 0);
    const len = (e: Entity) => (e.visual?.kind === 'procedural' ? e.visual.size[0] : 0);
    expect(full.reduce((s, p) => s + len(p), 0)).toBeCloseTo(4 - 0.9);
    expect(pieces[2]!.transform.position[1]).toBe(DOOR_HEIGHT);
    expect(typeof cutOpening(pieces[2]!, 0, 'door', String)).toBe('string'); // lintel
    expect(typeof cutOpening(w, 1.9, 'door', String)).toBe('string'); // does not fit
    expect(cutOpening(w, 0, 'window', String)).toHaveLength(4);
  });

  it('batch is one all-or-nothing edit: new hidden region + slab + walls stay secret for players', () => {
    const s = createSampleHouse();
    const slab = asEntity(buildFloorSlab('slab-x', 'floor-0', [6, -2], [9, 2], 'r-new'));
    const wall = asEntity(buildWall('wall-x', 'floor-0', [6, 2], [9, 2], { height: 3, exteriorNormal: [0, 0, 1], regionId: 'r-new' }));
    const r = applyEdit(s, {
      type: 'batch',
      ops: [
        { type: 'addRegion', region: { id: 'r-new', floorId: 'floor-0', name: 'Anexo', revealedTo: [] } },
        { type: 'addEntity', entity: slab },
        { type: 'addEntity', entity: wall },
      ],
    });
    if (!r.ok) throw new Error(r.message);
    expect(validateWorld(r.state)).toEqual([]);
    const player = projectWorld(r.state, { userId: 'player-b', role: 'player' });
    expect(JSON.stringify(player)).not.toContain('r-new');
    const bad = applyEdit(s, { type: 'batch', ops: [{ type: 'addEntity', entity: slab }] }); // unknown region
    expect(bad.ok).toBe(false);
  });

  it('regionAt finds the room under a point', () => {
    const s = createSampleHouse();
    expect(regionAt(s, 'floor-0', [-2.5, 0])).toBe('r-sala');
    expect(regionAt(s, 'floor-0', [3.5, 3.5])).toBe('r-cozinha');
    expect(regionAt(s, 'floor-0', [40, 40])).toBeUndefined();
  });
});
