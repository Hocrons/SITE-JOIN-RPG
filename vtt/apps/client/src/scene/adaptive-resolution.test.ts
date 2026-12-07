import { describe, expect, it } from 'vitest';
import { initialDprState, nextDpr } from './adaptive-resolution';

const feed = (s: ReturnType<typeof initialDprState>, ms: number, n: number, max: number, now: number) => {
  let last: number | null = null;
  for (let i = 0; i < n; i++) last = nextDpr(s, ms, true, max, now) ?? last;
  return last;
};

describe('adaptive resolution', () => {
  it('lowers the resolution step by step while frames are slow, never below 1', () => {
    const s = initialDprState(2);
    expect(feed(s, 40, 30, 2, 0)).toBe(1.75);
    expect(feed(s, 40, 30 * 10, 2, 0)).toBe(1);
  });

  it('ignores idle gaps of on-demand rendering but counts stalls of requested frames', () => {
    const s = initialDprState(2);
    for (let i = 0; i < 100; i++) expect(nextDpr(s, 500, false, 2, i)).toBeNull();
    expect(s.dpr).toBe(2);
    // GPU-bound burst pattern: quick frames then a long stall, mean ~37 ms
    let got: number | null = null;
    for (let i = 0; i < 30; i++) got = nextDpr(s, i % 10 === 9 ? 300 : 8, true, 2, 0) ?? got;
    expect(got).toBe(1.75);
  });

  it('raises again only after several fast windows and not right after lowering', () => {
    const s = initialDprState(2);
    feed(s, 40, 30, 2, 0); // 1.75
    expect(feed(s, 16, 30 * 8, 2, 5_000)).toBeNull(); // held
    expect(feed(s, 16, 30 * 8, 2, 40_000)).toBe(2);
  });
});
