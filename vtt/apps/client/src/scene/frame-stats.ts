import { useSyncExternalStore } from 'react';
import type { FrameStats } from './WorldViewport';

/**
 * Dev FPS readout as a tiny external store: the viewport publishes twice a second and only the readouts re-render
 * (it used to be App state, re-rendering the whole app and 3D tree 2×/s, in production too).
 */
let current: FrameStats | null = null;
const listeners = new Set<() => void>();

export function publishFrameStats(s: FrameStats): void {
  current = s;
  listeners.forEach((l) => l());
}

export function useFrameStats(): FrameStats | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => current,
  );
}
