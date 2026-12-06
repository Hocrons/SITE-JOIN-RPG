import { describe, expect, it } from 'vitest';
import { Group } from 'three';
import { findGltfNode } from './AssetMesh';

describe('GLB node lookup (M4)', () => {
  it('finds Blender-style names that three sanitized ("Door.001" → "Door001")', () => {
    const root = new Group();
    const door = new Group();
    door.name = 'Door001';
    door.userData.name = 'Door.001';
    root.add(door);
    expect(findGltfNode(root, 'Door.001')).toBe(door);
    expect(findGltfNode(root, 'Door001')).toBe(door);
    expect(findGltfNode(root, 'Drawer')).toBeUndefined();
  });
});
