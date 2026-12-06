import { describe, expect, it } from 'vitest';
import { squareCrop } from './capture';

describe('thumbnail crop (M4)', () => {
  it('pads to a square around the object and stays inside the canvas', () => {
    expect(squareCrop({ x: 100, y: 100, w: 100, h: 50 }, 1000, 800)).toEqual({ x: 85, y: 60, w: 130, h: 130 });
    expect(squareCrop({ x: 0, y: 0, w: 40, h: 40 }, 1000, 800)).toEqual({ x: 0, y: 0, w: 52, h: 52 });
    expect(squareCrop({ x: -500, y: -500, w: 3000, h: 3000 }, 1000, 800)).toEqual({ x: 200, y: 0, w: 800, h: 800 }); // centered on the object, clamped to the canvas
  });
});
