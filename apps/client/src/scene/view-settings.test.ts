import { describe, expect, it } from 'vitest';
import { approxWorldPosition, shouldLowerWall } from './view-settings';

describe('shouldLowerWall', () => {
  const southExterior = { exteriorNormal: [0, 0, 1] as [number, number, number], rotationY: 0 };
  it('respects up/down modes', () => {
    expect(shouldLowerWall('up', southExterior, [0, 0, 4], [0, 10, 20])).toBe(false);
    expect(shouldLowerWall('down', southExterior, [0, 0, 4], [0, 10, -20])).toBe(true);
  });
  it('lowers exterior walls only when the camera is outside them', () => {
    expect(shouldLowerWall('cutaway', southExterior, [0, 0, 4], [0, 10, 20])).toBe(true);
    expect(shouldLowerWall('cutaway', southExterior, [0, 0, 4], [0, 10, -20])).toBe(false);
  });
  it('lowers interior walls facing the camera from either side, keeps parallel ones', () => {
    const interiorAlongZ = { rotationY: Math.PI / 2 }; // normal ±X
    expect(shouldLowerWall('cutaway', interiorAlongZ, [0, 0, 0], [10, 10, 2])).toBe(true);
    expect(shouldLowerWall('cutaway', interiorAlongZ, [0, 0, 0], [-10, 10, 2])).toBe(true);
    expect(shouldLowerWall('cutaway', interiorAlongZ, [0, 0, 0], [0.5, 10, 20])).toBe(false);
  });
});

describe('approxWorldPosition', () => {
  it('accumulates parent offsets and floor elevation', () => {
    const entities = {
      root: { parentId: null, floorId: 'f1', transform: { position: [1, 0, 2] as [number, number, number] } },
      child: { parentId: 'root', floorId: 'f1', transform: { position: [0, 0.5, 0] as [number, number, number] } },
    };
    expect(approxWorldPosition(entities, [{ id: 'f1', elevation: 3 }], 'child')).toEqual([1, 3.5, 2]);
    expect(approxWorldPosition(entities, [], 'missing')).toBeUndefined();
  });
});
