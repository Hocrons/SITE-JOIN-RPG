import { describe, expect, it } from 'vitest';
import { createSampleHouse } from '@vtt/world-core';
import { buildSceneTree, canDrag, dropTarget, type SceneTreeNode } from './scene-tree';

describe('buildSceneTree (VTT-036)', () => {
  it('lists every entity exactly once under its floor, structure grouped', () => {
    const s = createSampleHouse();
    const tree = buildSceneTree(s);
    expect(tree.map((n) => n.floorId)).toEqual(['floor-0', 'floor-1']);
    const ids: string[] = [];
    const walk = (n: { entityId?: string; children?: unknown[] }) => {
      if (n.entityId) ids.push(n.entityId);
      (n.children as typeof n[] | undefined)?.forEach(walk);
    };
    tree.forEach(walk);
    expect(ids.sort()).toEqual(Object.keys(s.entities).sort());
    const ground = tree[0]!.children!;
    expect(ground.at(-1)?.kind).toBe('group');
    const cabinet = ground.find((n) => n.entityId === 'cabinet-1');
    expect(cabinet?.children?.length).toBeGreaterThan(0);
    // empty containers (pc-b's inventory) are internal nodes so they accept drops; plain props are leaves
    expect(ground.find((n) => n.entityId === 'pc-b')?.children).toEqual([]);
    expect(ground.find((n) => n.entityId === 'table-sala')?.children).toBeUndefined();
  });

  it('drop rules: items into containers, objects out to a floor, never into themselves (VTT-036b)', () => {
    const s = createSampleHouse();
    const tree = buildSceneTree(s);
    const find = (id: string): SceneTreeNode => {
      const all: SceneTreeNode[] = [];
      const walk = (n: SceneTreeNode) => (all.push(n), n.children?.forEach(walk));
      tree.forEach(walk);
      return all.find((n) => n.id === id || n.entityId === id)!;
    };
    expect(dropTarget(s, 'item-key', find('cabinet-1-drawer'))).toEqual({ parentId: 'cabinet-1-drawer' });
    expect(dropTarget(s, 'item-key', find('pc-b'))).toEqual({ parentId: 'pc-b' });
    expect(dropTarget(s, 'item-key', find('cabinet-1'))).toBeUndefined(); // already there
    expect(dropTarget(s, 'item-key', find('floor:floor-1'))).toEqual({ parentId: null, floorId: 'floor-1' });
    expect(dropTarget(s, 'table-sala', find('floor:floor-0'))).toBeUndefined(); // already loose there
    expect(dropTarget(s, 'cabinet-1', find('pc-b'))).toBeUndefined(); // furniture is not an item
    expect(dropTarget(s, 'item-key', find('struct:floor-0'))).toBeUndefined();
    expect(canDrag(s, 'slab-sala') || canDrag(s, 'pc-a')).toBe(false);
  });
});
