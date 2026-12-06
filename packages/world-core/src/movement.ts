import type { Entity, Floor, FloorId, Viewer, WorldState } from './model.js';
import { isVisibleTo } from './projection.js';

/**
 * Spatial movement rules (VTT-028, docs/specs/MOVEMENT.md). The VTT only checks *where* something may stand and
 * whether the straight path is physically open; speed, actions and turn order belong to the tabletop rules engine.
 */

type Point2 = readonly [number, number];

/** Footprint radius used for collision (a person-sized token). */
export const CHARACTER_RADIUS = 0.25;
/** Wall pieces whose bottom is above this height (lintels) do not block walking. */
export const WALKABLE_CLEARANCE = 1.0;
/** Max distance from the stairs end to use them. */
export const STAIR_REACH = 1.5;
/** How far before the foot a character lands when going down. */
const STAIR_EXIT = 0.5;

interface Box {
  cx: number;
  cz: number;
  ry: number;
  hx: number;
  hz: number;
}

const toLocal = (b: Box, p: Point2): Point2 => {
  const dx = p[0] - b.cx;
  const dz = p[1] - b.cz;
  return [dx * Math.cos(b.ry) - dz * Math.sin(b.ry), dx * Math.sin(b.ry) + dz * Math.cos(b.ry)];
};

function boxOf(e: Entity): Box | undefined {
  if (e.visual?.kind !== 'procedural') return undefined;
  const [w, , d] = e.visual.size;
  const [sx, , sz] = e.transform.scale;
  return { cx: e.transform.position[0], cz: e.transform.position[2], ry: e.transform.rotation[1], hx: (w * sx) / 2, hz: (d * sz) / 2 };
}

/** Floor slabs (structure role 'floor', root) of `floorId` containing the point. */
export function floorSlabsAt(state: WorldState, floorId: FloorId, p: Point2): Entity[] {
  const out: Entity[] = [];
  for (const e of Object.values(state.entities)) {
    if (e.floorId !== floorId || e.structure?.role !== 'floor' || e.parentId !== null) continue;
    const b = boxOf(e);
    if (!b) continue;
    const [lx, lz] = toLocal(b, p);
    if (Math.abs(lx) <= b.hx && Math.abs(lz) <= b.hz) out.push(e);
  }
  return out;
}

function blockers(state: WorldState, floorId: FloorId): Box[] {
  const out: Box[] = [];
  for (const e of Object.values(state.entities)) {
    if (e.floorId !== floorId || e.structure?.role !== 'wall' || e.parentId !== null) continue;
    if (e.transform.position[1] >= WALKABLE_CLEARANCE) continue;
    const b = boxOf(e);
    if (b) out.push(b);
  }
  return out;
}

const inside = (b: Box, p: Point2, r: number) => {
  const [lx, lz] = toLocal(b, p);
  return Math.abs(lx) < b.hx + r && Math.abs(lz) < b.hz + r;
};

/** Segment vs box expanded by r (slab test in the box's local frame). */
function segmentHits(b: Box, a: Point2, c: Point2, r: number): boolean {
  const p0 = toLocal(b, a);
  const p1 = toLocal(b, c);
  let t0 = 0;
  let t1 = 1;
  for (let axis = 0; axis < 2; axis++) {
    const h = (axis === 0 ? b.hx : b.hz) + r;
    const s = p0[axis]!;
    const d = p1[axis]! - s;
    if (Math.abs(d) < 1e-12) {
      if (s <= -h || s >= h) return false;
      continue;
    }
    let ta = (-h - s) / d;
    let tb = (h - s) / d;
    if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta);
    t1 = Math.min(t1, tb);
    if (t0 >= t1) return false;
  }
  return true;
}

/** A standable spot on `floorId`: on a slab the viewer can see (no layout leak), not inside a wall. */
export function standError(state: WorldState, viewer: Viewer, floorId: FloorId, p: Point2): string | undefined {
  const slabs = floorSlabsAt(state, floorId, p).filter((s) => viewer.role === 'gm' || isVisibleTo(state, s.id, viewer));
  if (slabs.length === 0) return 'Não há piso conhecido nesse ponto.';
  if (blockers(state, floorId).some((b) => inside(b, p, CHARACTER_RADIUS))) return 'Não há espaço nesse ponto.';
  return undefined;
}

/** Straight-line walk on one floor. Walls the token already overlaps are ignored so it can always step out. */
export function walkError(state: WorldState, viewer: Viewer, floorId: FloorId, from: Point2, to: Point2): string | undefined {
  const stand = standError(state, viewer, floorId, to);
  if (stand) return stand;
  for (const b of blockers(state, floorId)) {
    if (inside(b, from, CHARACTER_RADIUS)) continue;
    if (segmentHits(b, from, to, CHARACTER_RADIUS)) return 'O caminho está bloqueado por uma parede.';
  }
  return undefined;
}

export interface StairEnds {
  /** Foot (lower floor) and top (upper floor), world XZ. */
  foot: Point2;
  top: Point2;
  lower: Floor;
  upper: Floor | undefined;
}

export function stairEnds(state: WorldState, stairs: Entity): StairEnds | undefined {
  const info = stairs.structure?.role === 'stairs' ? stairs.structure.stairs : undefined;
  const lower = state.floors.find((f) => f.id === stairs.floorId);
  if (!info || !lower) return undefined;
  const [px, , pz] = stairs.transform.position;
  const ry = stairs.transform.rotation[1];
  const ux = Math.cos(ry);
  const uz = -Math.sin(ry);
  const h = info.run / 2;
  return {
    foot: [px - ux * h, pz - uz * h],
    top: [px + ux * h, pz + uz * h],
    lower,
    upper: state.floors.find((f) => f.index === lower.index + 1),
  };
}

/** Where a character on `floorId` at `at` ends up when using the stairs, or an error. */
export function stairsDestination(
  state: WorldState,
  stairs: Entity,
  floorId: FloorId,
  at: Point2,
): { floorId: FloorId; position: Point2 } | string {
  const ends = stairEnds(state, stairs);
  if (!ends) return 'Isto não é uma escada utilizável.';
  const dist = (p: Point2) => Math.hypot(p[0] - at[0], p[1] - at[1]);
  if (floorId === ends.lower.id && dist(ends.foot) <= STAIR_REACH) {
    if (!ends.upper) return 'A escada não leva a nenhum andar.';
    return { floorId: ends.upper.id, position: ends.top };
  }
  if (ends.upper && floorId === ends.upper.id && dist(ends.top) <= STAIR_REACH) {
    const run = Math.hypot(ends.top[0] - ends.foot[0], ends.top[1] - ends.foot[1]) || 1;
    const ux = (ends.top[0] - ends.foot[0]) / run;
    const uz = (ends.top[1] - ends.foot[1]) / run;
    return { floorId: ends.lower.id, position: [ends.foot[0] - ux * STAIR_EXIT, ends.foot[1] - uz * STAIR_EXIT] };
  }
  return 'Chegue mais perto do início ou do topo da escada.';
}
