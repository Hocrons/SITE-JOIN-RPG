/** Grid/angle snapping for editor placement (VTT-031). */
export const GRID_STEP_M = 0.25;
export const ANGLE_STEP_RAD = Math.PI / 12; // 15°

export function snap(value: number, step: number): number {
  const s = Math.round(value / step) * step;
  return Math.round(s * 1000) / 1000; // avoid 0.30000000000000004
}

/** Normalizes an angle to (-π, π]. */
export function normalizeAngle(rad: number): number {
  const twoPi = Math.PI * 2;
  let a = ((rad % twoPi) + twoPi) % twoPi;
  if (a > Math.PI) a -= twoPi;
  return Math.round(a * 1e6) / 1e6;
}
