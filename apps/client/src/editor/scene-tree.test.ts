import { describe, expect, it } from 'vitest';
import { createSampleHouse } from '@vtt/world-core';
import { buildSceneTree } from './scene-tree';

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
  });
});
