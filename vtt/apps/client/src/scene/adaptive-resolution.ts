/**
 * Adaptive render resolution (desktop plan phase 2). The map is fill-rate bound on integrated GPUs, and a HiDPI
 * screen (dpr 2) draws 4× the pixels. Only frames that were already requested when the previous one finished are
 * measured (on-demand rendering leaves idle gaps that are not slowness, which is why drei's PerformanceMonitor does
 * not fit here). The mean is used, not the mean: a GPU-bound browser renders a burst of quick frames and then
 * stalls for hundreds of ms.
 */
export const DPR_STEP = 0.25;
export const MIN_DPR = 1;
const WINDOW = 30; // frames per decision
const SLOW_MS = 1000 / 40; // below 40 FPS: lower the resolution
const FAST_MS = 1000 / 58; // at (or near) 60 FPS for a few windows: try a bit more
const RAISE_AFTER = 8; // fast windows in a row (~4 s of smooth continuous frames) before raising
const HOLD_AFTER_LOWER_MS = 30_000; // no raise right after lowering (avoids flip-flopping)

export interface DprState {
  dpr: number;
  frames: number[];
  fastWindows: number;
  lastLowerAt: number;
}

export const initialDprState = (max: number): DprState => ({ dpr: max, frames: [], fastWindows: 0, lastLowerAt: -Infinity });

/**
 * Feeds one frame: ms since the previous frame and whether that previous frame had already requested this one
 * (back-to-back). Returns the new dpr when it should change.
 */
export function nextDpr(s: DprState, frameMs: number, backToBack: boolean, max: number, now: number): number | null {
  if (!backToBack || frameMs > 2000) return null; // idle gap, or a hidden tab
  s.frames.push(frameMs);
  if (s.frames.length < WINDOW) return null;
  const mean = s.frames.reduce((a, b) => a + b, 0) / s.frames.length; // mean (see above)
  s.frames = [];
  if (mean > SLOW_MS && s.dpr > MIN_DPR) {
    s.fastWindows = 0;
    s.lastLowerAt = now;
    s.dpr = Math.max(MIN_DPR, s.dpr - DPR_STEP);
    return s.dpr;
  }
  if (mean < FAST_MS && s.dpr < max) {
    s.fastWindows++;
    if (s.fastWindows >= RAISE_AFTER && now - s.lastLowerAt > HOLD_AFTER_LOWER_MS) {
      s.fastWindows = 0;
      s.dpr = Math.min(max, s.dpr + DPR_STEP);
      return s.dpr;
    }
    return null;
  }
  s.fastWindows = 0;
  return null;
}
