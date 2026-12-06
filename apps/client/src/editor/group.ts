import { regionAt, type EditOp, type Vec3, type WorldState } from '@vtt/world-core';

/** Multi-selection helpers (VTT-031b). Roots only; parts move with their parent. */

const r3 = (n: number) => Math.round(n * 1000) / 1000 || 0;

function normalize(rad: number): number {
  const twoPi = Math.PI * 2;
  let a = ((rad % twoPi) + twoPi) % twoPi;
  if (a > Math.PI) a -= twoPi;
  return Math.round(a * 1e6) / 1e6;
}

/**
 * Moves/rotates the primary root to (position, rotationY) and applies the same rigid motion to the other roots:
 * translation delta, and rotation about the primary's new origin. Each moved root takes the region of the room
 * under it (secrecy). One batch = one undo step.
 */
export function groupTransformOp(draft: WorldState, primaryId: string, otherIds: string[], position: Vec3, rotationY: number): EditOp | string {
  const primary = draft.entities[primaryId];
  if (!primary) return 'Objeto não encontrado.';
  const [px, , pz] = primary.transform.position;
  const dTheta = rotationY - primary.transform.rotation[1];
  const cos = Math.cos(dTheta);
  const sin = Math.sin(dTheta);
  const ops: EditOp[] = [];
  for (const id of [primaryId, ...otherIds]) {
    const e = draft.entities[id];
    if (!e || e.parentId !== null) continue;
    // offset from old primary origin, rotated about Y (three.js: +θ turns +X toward -Z)
    const ox = e.transform.position[0] - px;
    const oz = e.transform.position[2] - pz;
    const nx = r3(position[0] + ox * cos + oz * sin);
    const nz = r3(position[2] - ox * sin + oz * cos);
    const region = regionAt(draft, e.floorId, [nx, nz]);
    ops.push({
      type: 'updateEntity',
      id,
      patch: {
        transform: { ...e.transform, position: [nx, e.transform.position[1], nz], rotation: [e.transform.rotation[0], normalize(e.transform.rotation[1] + dTheta), e.transform.rotation[2]] },
        ...(region ? { regionId: region } : {}),
      },
    });
  }
  return { type: 'batch', ops };
}

export function groupRemoveOp(ids: string[]): EditOp {
  return { type: 'batch', ops: ids.map((id) => ({ type: 'removeEntity' as const, id })) };
}
