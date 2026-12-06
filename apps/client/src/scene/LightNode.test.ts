import { describe, expect, it } from 'vitest';
import { effectFactor } from './LightNode';

describe('light effects (VTT-037b)', () => {
  it('steady is constant; flicker stays in 0.55–1; blink is mostly on with short dark gaps', () => {
    const ts = Array.from({ length: 2000 }, (_, i) => i * 0.01);
    expect(ts.every((t) => effectFactor('steady', t, 3) === 1 && effectFactor(undefined, t, 3) === 1)).toBe(true);
    const f = ts.map((t) => effectFactor('flicker', t, 3));
    expect(Math.min(...f)).toBeGreaterThanOrEqual(0.55);
    expect(Math.max(...f)).toBeLessThanOrEqual(1);
    expect(new Set(f.map((v) => v.toFixed(2))).size).toBeGreaterThan(10);
    const b = ts.map((t) => effectFactor('blink', t, 3));
    const offRatio = b.filter((v) => v < 0.5).length / b.length;
    expect(offRatio).toBeGreaterThan(0.05);
    expect(offRatio).toBeLessThan(0.25);
  });
});
