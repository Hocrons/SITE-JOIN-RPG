import { invalidate } from '@react-three/fiber';

/**
 * On-demand rendering (desktop plan, phase 2): the canvas renders only when something changes (`frameloop="demand"`).
 * React prop changes and camera controls invalidate by themselves; animations call `keepRendering()` while they move,
 * and anything that changes what casts shadows calls `markShadowsDirty()` (shadow maps are not redrawn every frame).
 */
let shadowsDirty = true;

/** Request one more frame (from useFrame while an animation is still moving, or from outside React). */
export function keepRendering(): void {
  invalidate();
}

/** Shadow casters moved/appeared/disappeared: redraw the shadow maps on the next frame. */
export function markShadowsDirty(): void {
  shadowsDirty = true;
  invalidate();
}

/** Read and clear the shadow flag (once per frame, by ShadowUpdater). */
export function consumeShadowsDirty(): boolean {
  const d = shadowsDirty;
  shadowsDirty = false;
  return d;
}
