import { describe, expect, it } from 'vitest';
import { ANGLE_STEP_RAD, GRID_STEP_M, normalizeAngle, snap } from './snap';

describe('snap', () => {
  it('snaps to grid and angle steps without float noise', () => {
    expect(snap(0.37, GRID_STEP_M)).toBe(0.25);
    expect(snap(-1.13, GRID_STEP_M)).toBe(-1.25);
    expect(snap(0.3, 0.1)).toBe(0.3);
    expect(snap(0.27, ANGLE_STEP_RAD)).toBeCloseTo(Math.PI / 12, 3);
  });
  it('normalizes angles', () => {
    expect(normalizeAngle(Math.PI * 2 + 0.5)).toBeCloseTo(0.5);
    expect(normalizeAngle(-Math.PI * 1.5)).toBeCloseTo(Math.PI / 2);
  });
});
