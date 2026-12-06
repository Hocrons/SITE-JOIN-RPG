import { describe, expect, it } from 'vitest';
import { assignRoomRegionOps, closeOpeningOps, snapToWallEnd, buildStairs, nextFloor, regionAt, alongWall, buildFloorSlab, buildWall, cutOpening, DOOR_HEIGHT, outwardNormal } from './builders.js';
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
    expect(w.visual).toMatchObject({ size: [5.15, 3, 0.15] }); // + half thickness at each end (corner join)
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
    expect(full.reduce((s, p) => s + len(p), 0)).toBeCloseTo(4 + 0.15 - 0.9);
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

  it('stacks floors, removes only the top floor with its content, builds stairs', () => {
    let s = createSampleHouse();
    const f2 = nextFloor(s, 'floor-2');
    const f1 = s.floors.find((f) => f.id === 'floor-1')!;
    expect(f2).toMatchObject({ index: 2, elevation: f1.elevation + f1.height });
    let r = applyEdit(s, { type: 'batch', ops: [
      { type: 'addFloor', floor: f2 },
      { type: 'addRegion', region: { id: 'r-sotao', floorId: 'floor-2', name: 'Sótão', revealedTo: [] } },
      { type: 'addEntity', entity: asEntity(buildFloorSlab('slab-sotao', 'floor-2', [-2, -2], [2, 2], 'r-sotao')) },
    ] });
    if (!r.ok) throw new Error(r.message);
    s = r.state;
    expect(applyEdit(s, { type: 'removeFloor', id: 'floor-0' }).ok).toBe(false);
    r = applyEdit(s, { type: 'removeFloor', id: 'floor-2' });
    if (!r.ok) throw new Error(r.message);
    expect(r.state.floors).toHaveLength(2);
    expect(r.state.regions['r-sotao']).toBeUndefined();
    expect(r.state.entities['slab-sotao']).toBeUndefined();

    const stairs = buildStairs('st', 'floor-0', [0, 0], [3, 0], 3);
    if (typeof stairs === 'string') throw new Error(stairs);
    expect(stairs.length).toBe(1 + 17);
    const last = stairs.at(-1)!;
    expect(last.visual?.kind === 'procedural' && last.visual.size[1]).toBeCloseTo(3);
    const added = applyEdit(createSampleHouse(), { type: 'batch', ops: stairs.map((entity) => ({ type: 'addEntity' as const, entity })) });
    expect(added.ok).toBe(true);
    expect(typeof buildStairs('x', 'floor-0', [0, 0], [0.5, 0], 3)).toBe('string');
  });

  it('edits floor height (floors above shift), removes unused regions, re-assigns a room with its contents', () => {
    let s = createSampleHouse();
    const f1 = s.floors.find((f) => f.id === 'floor-1')!;
    let r = applyEdit(s, { type: 'batch', ops: [{ type: 'addFloor', floor: nextFloor(s, 'floor-2') }, { type: 'updateFloor', id: 'floor-0', patch: { height: 3.5 } }] });
    if (!r.ok) throw new Error(r.message);
    expect(r.state.floors.find((f) => f.id === 'floor-1')!.elevation).toBeCloseTo(f1.elevation + 0.5);
    expect(r.state.floors.find((f) => f.id === 'floor-2')!.elevation).toBeCloseTo(f1.elevation + f1.height + 0.5);
    expect(applyEdit(s, { type: 'updateFloor', id: 'floor-0', patch: { height: 1 } }).ok).toBe(false);

    expect(applyEdit(s, { type: 'removeRegion', id: 'r-sala' }).ok).toBe(false);
    r = applyEdit(s, { type: 'batch', ops: [{ type: 'addRegion', region: { id: 'r-porao', floorId: 'floor-0', name: 'Porão', revealedTo: [] } }] });
    if (!r.ok) throw new Error(r.message);
    s = r.state;
    const ops = assignRoomRegionOps(s, 'slab-sala', 'r-porao');
    if (typeof ops === 'string') throw new Error(ops);
    r = applyEdit(s, { type: 'batch', ops });
    if (!r.ok) throw new Error(r.message);
    expect(r.state.entities['slab-sala']!.regionId).toBe('r-porao');
    expect(r.state.entities['table-sala']!.regionId).toBe('r-porao');
    expect(r.state.entities['pc-a']!.regionId).toBe('r-porao');
    expect(r.state.entities['desk']!.regionId).toBe('r-escritorio');
    expect(applyEdit(r.state, { type: 'removeRegion', id: 'r-sala' }).ok).toBe(false); // walls/stairs still use it
    expect(typeof assignRoomRegionOps(s, 'table-sala', 'r-porao')).toBe('string');
    expect(typeof assignRoomRegionOps(s, 'slab-sala', 'r-corredor')).toBe('string');
  });

  it('snaps to wall ends and closes openings back to the wall they were cut from (VTT-032c)', () => {
    let s = createSampleHouse();
    const wall = asEntity(buildWall('wx', 'floor-0', [6, -2], [10, -2], { height: 3 }));
    let r = applyEdit(s, { type: 'addEntity', entity: wall });
    if (!r.ok) throw new Error(r.message);
    s = r.state;
    expect(snapToWallEnd(s, 'floor-0', [9.8, -1.8])).toEqual([10, -2]);
    expect(snapToWallEnd(s, 'floor-0', [8, 0])).toEqual([8, 0]);
    expect(snapToWallEnd(s, 'floor-0', [-5.1, 3.9])).toEqual([-5, 4]); // sample walls: box ends

    // two doors in the same wall, then close the first: the second stays
    const d1 = cutOpening(wall, -1, 'door', (i) => `d1-${i}`) as Entity[];
    r = applyEdit(s, { type: 'batch', ops: [{ type: 'removeEntity', id: 'wx' }, ...d1.map((entity) => ({ type: 'addEntity' as const, entity }))] });
    if (!r.ok) throw new Error(r.message);
    s = r.state;
    const right = s.entities['d1-1']!;
    const d2 = cutOpening(right, alongWall(right, [8.5, -2]), 'window', (i) => `d2-${i}`) as Entity[];
    r = applyEdit(s, { type: 'batch', ops: [{ type: 'removeEntity', id: 'd1-1' }, ...d2.map((entity) => ({ type: 'addEntity' as const, entity }))] });
    if (!r.ok) throw new Error(r.message);
    s = r.state;
    expect(s.entities['d2-0']!.structure!.opening).toEqual({ cut: 'd2-0', prev: ['d1-0'] });
    // close the window (d2): pieces merge into one wall that belongs to cut d1 again
    let ops = closeOpeningOps(s, 'd2-2');
    if (typeof ops === 'string') throw new Error(ops);
    r = applyEdit(s, { type: 'batch', ops });
    if (!r.ok) throw new Error(r.message);
    s = r.state;
    expect(Object.keys(s.entities).filter((k) => k.startsWith('d2-'))).toEqual(['d2-0']);
    expect(s.entities['d2-0']!.structure!.opening).toEqual({ cut: 'd1-0' });
    // close the door (d1): back to one full wall of the original length
    ops = closeOpeningOps(s, 'd1-2');
    if (typeof ops === 'string') throw new Error(ops);
    r = applyEdit(s, { type: 'batch', ops });
    if (!r.ok) throw new Error(r.message);
    const walls = Object.values(r.state.entities).filter((e) => e.id.startsWith('d1-') || e.id.startsWith('d2-'));
    expect(walls).toHaveLength(1);
    expect(walls[0]!.visual).toMatchObject({ size: [4.15, 3, 0.15] });
    expect(walls[0]!.transform.position).toEqual([8, 0, -2]);
    expect(walls[0]!.structure!.opening).toBeUndefined();
    expect(typeof closeOpeningOps(r.state, walls[0]!.id)).toBe('string');
  });

  it('wall ends follow transform edits', () => {
    const s = createSampleHouse();
    const w = asEntity(buildWall('wy', 'floor-0', [6, 0], [8, 0], { height: 3 }));
    let r = applyEdit(s, { type: 'addEntity', entity: w });
    if (!r.ok) throw new Error(r.message);
    r = applyEdit(r.state, { type: 'updateEntity', id: 'wy', patch: { transform: { ...w.transform, position: [7, 0, 1], rotation: [0, Math.PI / 2, 0] } } });
    if (!r.ok) throw new Error(r.message);
    const ends = r.state.entities['wy']!.structure!.ends!;
    expect(ends[0][0]).toBeCloseTo(7);
    expect(ends[0][1]).toBeCloseTo(2); // +90° turns +X toward -Z: A (−1 on X) goes to +Z
    expect(ends[1][1]).toBeCloseTo(0);
  });
});
