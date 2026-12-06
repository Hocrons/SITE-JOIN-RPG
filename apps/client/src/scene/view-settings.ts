import type { Vec3 } from '@vtt/world-core';

/** Local, per-participant view settings. Never sent to the server; never affect authoritative state. */
export type WallMode = 'up' | 'cutaway' | 'down';
export type CameraPreset = 'top' | 'iso' | 'perspective';

export interface ViewSettings {
  floorIndex: number;
  wallMode: WallMode;
  showRoof: boolean;
  preset: CameraPreset;
  reducedMotion: boolean;
}

export const WALL_STUB_HEIGHT = 0.35;

/**
 * Decides whether a wall is lowered (Sims-like cutaway). Pure function for testability.
 * - Exterior walls (one-sided): lowered when the camera is on their outer side.
 * - Interior walls (two-sided, normal from rotationY): lowered when they face the camera from either side;
 *   walls roughly parallel to the view direction stay up.
 */
export function shouldLowerWall(
  mode: WallMode,
  wall: { exteriorNormal?: Vec3 | undefined; rotationY: number },
  wallWorldPos: Vec3,
  cameraPos: Vec3,
): boolean {
  if (mode === 'up') return false;
  if (mode === 'down') return true;
  const dx = cameraPos[0] - wallWorldPos[0];
  const dz = cameraPos[2] - wallWorldPos[2];
  const len = Math.hypot(dx, dz) || 1;
  if (wall.exteriorNormal) {
    return (dx * wall.exteriorNormal[0] + dz * wall.exteriorNormal[2]) / len > 0.15;
  }
  const nx = Math.sin(wall.rotationY);
  const nz = Math.cos(wall.rotationY);
  return Math.abs(dx * nx + dz * nz) / len > 0.35;
}

/** Approximate world position of an entity (root position + floor elevation + local offsets, ignoring parent rotation). */
export function approxWorldPosition(
  entities: Record<string, { parentId: string | null; floorId: string; transform: { position: Vec3 } }>,
  floors: Array<{ id: string; elevation: number }>,
  id: string,
): Vec3 | undefined {
  let e = entities[id];
  if (!e) return undefined;
  const p: Vec3 = [0, 0, 0];
  while (e) {
    p[0] += e.transform.position[0];
    p[1] += e.transform.position[1];
    p[2] += e.transform.position[2];
    if (e.parentId === null) {
      p[1] += floors.find((f) => f.id === e!.floorId)?.elevation ?? 0;
      break;
    }
    e = entities[e.parentId];
  }
  return p;
}
