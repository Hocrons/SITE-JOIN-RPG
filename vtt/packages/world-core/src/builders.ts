import type { Entity, EntityId, Floor, FloorId, Vec3, WorldState } from './model.js';
import { floorSlabsAt } from './movement.js';
import type { EditOp } from './editing.js';

/**
 * Structure generators for the editor (docs/specs/EDITOR.md, VTT-032). They return plain entities with existing
 * `structure` roles; callers wrap them in edit ops. Walls are boxes along local X, bottom-anchored, rotated about Y.
 */
export const WALL_THICKNESS = 0.15;
export const DOOR_WIDTH = 0.9;
export const DOOR_HEIGHT = 2.1;
export const WINDOW_WIDTH = 1.0;
export const WINDOW_SILL = 0.9;
export const WINDOW_TOP = 2.1;
const MARGIN = 0.1;
const EXTERIOR_COLOR = '#6b625a';
const INTERIOR_COLOR = '#8a8178';

export type Point2 = [number, number]; // floor-local X, Z

const r3 = (n: number) => Math.round(n * 1000) / 1000 || 0; // no -0

function base(id: string, floorId: FloorId, name: string): Omit<Entity, 'transform'> {
  return { id, kind: 'structure', name, floorId, parentId: null, components: {}, gm: { hidden: false } };
}

/** Unit normal of segment AB in XZ pointing away from `center`. */
export function outwardNormal(a: Point2, b: Point2, center: Point2): Vec3 {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const len = Math.hypot(dx, dz) || 1;
  let nx = -dz / len;
  let nz = dx / len;
  const mx = (a[0] + b[0]) / 2 - center[0];
  const mz = (a[1] + b[1]) / 2 - center[1];
  if (nx * mx + nz * mz < 0) {
    nx = -nx;
    nz = -nz;
  }
  return [r3(nx), 0, r3(nz)];
}

export interface WallOptions {
  height: number;
  exteriorNormal?: Vec3;
  regionId?: string;
  /** Extend both ends by half the thickness so walls meeting at a corner close it (default true). */
  join?: boolean;
}

export function buildWall(id: string, floorId: FloorId, a: Point2, b: Point2, opts: WallOptions): Entity | string {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const logical = Math.hypot(dx, dz);
  if (logical < 0.2) return 'Parede curta demais (mínimo 0,2 m).';
  const length = logical + (opts.join === false ? 0 : WALL_THICKNESS);
  const e: Entity = {
    ...base(id, floorId, 'Parede'),
    transform: { position: [r3((a[0] + b[0]) / 2), 0, r3((a[1] + b[1]) / 2)], rotation: [0, r3(-Math.atan2(dz, dx)), 0], scale: [1, 1, 1] },
    visual: { kind: 'procedural', shape: 'box', size: [r3(length), opts.height, WALL_THICKNESS], color: opts.exteriorNormal ? EXTERIOR_COLOR : INTERIOR_COLOR },
    structure: {
      role: 'wall',
      ...(opts.exteriorNormal ? { exteriorNormal: opts.exteriorNormal } : {}),
      ends: [
        [r3(a[0]), r3(a[1])],
        [r3(b[0]), r3(b[1])],
      ],
    },
  };
  if (opts.regionId) e.regionId = opts.regionId;
  return e;
}

/** Logical end points of the walls on a floor (stored `ends`, else the box ends of full-height pieces). */
export function wallEnds(state: WorldState, floorId: FloorId): Point2[] {
  const out: Point2[] = [];
  const seen = new Set<string>();
  const push = (p: Point2) => {
    const k = `${p[0]},${p[1]}`;
    if (!seen.has(k)) (seen.add(k), out.push(p));
  };
  for (const e of Object.values(state.entities)) {
    if (e.floorId !== floorId || e.structure?.role !== 'wall' || e.parentId !== null) continue;
    if (e.structure.ends) {
      for (const p of e.structure.ends) push([p[0], p[1]]);
    } else if (!e.structure.opening && e.transform.position[1] === 0 && e.visual?.kind === 'procedural') {
      const half = e.visual.size[0] / 2;
      const ry = e.transform.rotation[1];
      const [px, , pz] = e.transform.position;
      push([r3(px - Math.cos(ry) * half), r3(pz + Math.sin(ry) * half)]);
      push([r3(px + Math.cos(ry) * half), r3(pz - Math.sin(ry) * half)]);
    }
  }
  return out;
}

/** Snaps a point to the nearest wall end within `tolerance` meters (corner joins). */
export function snapToWallEnd(state: WorldState, floorId: FloorId, p: Point2, tolerance = 0.35): Point2 {
  let best: Point2 = p;
  let bestD = tolerance;
  for (const q of wallEnds(state, floorId)) {
    const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (d <= bestD) (best = q, (bestD = d));
  }
  return best;
}

export function buildFloorSlab(id: string, floorId: FloorId, c0: Point2, c1: Point2, regionId?: string, color = '#3b3128'): Entity | string {
  const w = Math.abs(c1[0] - c0[0]);
  const d = Math.abs(c1[1] - c0[1]);
  if (w < 0.5 || d < 0.5) return 'Cômodo pequeno demais (mínimo 0,5 × 0,5 m).';
  const e: Entity = {
    ...base(id, floorId, 'Piso'),
    transform: { position: [r3((c0[0] + c1[0]) / 2), -0.1, r3((c0[1] + c1[1]) / 2)], rotation: [0, 0, 0], scale: [1, 1, 1] },
    visual: { kind: 'procedural', shape: 'box', size: [r3(w), 0.1, r3(d)], color },
    structure: { role: 'floor' },
  };
  if (regionId) e.regionId = regionId;
  return e;
}

export type OpeningKind = 'door' | 'window';

/**
 * Splits a full-height wall segment around an opening centered at `along` (meters from the segment center, local X).
 * Returns the replacement pieces (ids from `newId`) or an error message.
 */
export function cutOpening(wall: Entity, along: number, kind: OpeningKind, newId: (i: number) => string): Entity[] | string {
  const v = wall.visual;
  if (wall.structure?.role !== 'wall' || v?.kind !== 'procedural') return 'Selecione uma parede.';
  if (wall.transform.position[1] !== 0) return 'Aberturas só podem ser feitas em paredes inteiras (não em vergas).';
  const [len, h, t] = v.size;
  const width = kind === 'door' ? DOOR_WIDTH : WINDOW_WIDTH;
  const top = kind === 'door' ? DOOR_HEIGHT : WINDOW_TOP;
  const half = len / 2;
  const g0 = along - width / 2;
  const g1 = along + width / 2;
  if (g0 < -half + MARGIN || g1 > half - MARGIN || top > h - 0.05) return 'A abertura não cabe nesta parede.';

  const ry = wall.transform.rotation[1];
  const [px, , pz] = wall.transform.position;
  const pieces: Array<{ from: number; to: number; y: number; h: number }> = [
    { from: -half, to: g0, y: 0, h },
    { from: g1, to: half, y: 0, h },
    { from: g0, to: g1, y: top, h: h - top },
  ];
  if (kind === 'window') pieces.push({ from: g0, to: g1, y: 0, h: WINDOW_SILL });

  return pieces.map((p, i) => {
    const mid = (p.from + p.to) / 2;
    const piece: Entity = JSON.parse(JSON.stringify(wall)) as Entity;
    piece.id = newId(i);
    const prev = wall.structure!.opening ? [...(wall.structure!.opening.prev ?? []), wall.structure!.opening.cut] : undefined;
    piece.structure = { ...piece.structure!, opening: { cut: newId(0), ...(prev ? { prev } : {}) } };
    piece.transform.position = [r3(px + Math.cos(ry) * mid), p.y, r3(pz - Math.sin(ry) * mid)];
    piece.visual = { ...v, size: [r3(p.to - p.from), r3(p.h), t] };
    return piece;
  });
}

/** Local-X coordinate (from the wall center) of a floor-local point projected onto the wall axis. */
export function alongWall(wall: Entity, point: Point2): number {
  const ry = wall.transform.rotation[1];
  const dx = point[0] - wall.transform.position[0];
  const dz = point[1] - wall.transform.position[2];
  return dx * Math.cos(ry) - dz * Math.sin(ry);
}

/**
 * Region of the floor slab under a floor-local point (VTT-033/038). Used when placing or moving objects so they
 * inherit the fog of the room they end up in. Undefined when no slab with a region covers the point.
 */
export function regionAt(state: WorldState, floorId: FloorId, point: Point2): string | undefined {
  return floorSlabsAt(state, floorId, point).find((e) => e.regionId)?.regionId;
}

/** Next floor stacked on top of the current highest one (VTT-032b). */
export function nextFloor(state: WorldState, id: string, height = 3): Floor {
  const top = state.floors.reduce((a, b) => (b.index > a.index ? b : a));
  return { id, name: `Andar ${top.index + 2}`, index: top.index + 1, elevation: r3(top.elevation + top.height), height };
}

export const STAIR_WIDTH = 1.0;
const STAIR_RISER = 0.18;

/**
 * Straight stairs from A (bottom) towards B (top), rising `rise` meters (VTT-032b). Returns a root (no visual) with one
 * child per step, all `structure.role = 'stairs'`. Floor change for characters is VTT-028.
 */
export function buildStairs(id: string, floorId: FloorId, a: Point2, b: Point2, rise: number, regionId?: string): Entity[] | string {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const run = Math.hypot(dx, dz);
  if (run < 1) return 'Escada curta demais (mínimo 1 m).';
  const steps = Math.max(2, Math.round(rise / STAIR_RISER));
  const tread = run / steps;
  const riser = rise / steps;
  const root: Entity = {
    ...base(id, floorId, 'Escada'),
    transform: { position: [r3((a[0] + b[0]) / 2), 0, r3((a[1] + b[1]) / 2)], rotation: [0, r3(-Math.atan2(dz, dx)), 0], scale: [1, 1, 1] },
    structure: { role: 'stairs', stairs: { run: r3(run), rise: r3(rise) } },
  };
  if (regionId) root.regionId = regionId;
  const children: Entity[] = [];
  for (let i = 0; i < steps; i++) {
    children.push({
      ...base(`${id}--step-${i}`, floorId, `Degrau ${i + 1}`),
      parentId: id,
      transform: { position: [r3(-run / 2 + (i + 0.5) * tread), 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      visual: { kind: 'procedural', shape: 'box', size: [r3(tread), r3(riser * (i + 1)), STAIR_WIDTH], color: '#5b4a3a' },
      structure: { role: 'stairs' },
    });
  }
  return [root, ...children];
}

/**
 * Moves a room (floor slab) to another region together with every root standing on it (VTT-038), so secrecy follows
 * the room. Walls keep their own region. Returns one batch.
 */
export function assignRoomRegionOps(state: WorldState, slabId: string, regionId: string): EditOp[] | string {
  const slab = state.entities[slabId];
  if (!slab || slab.structure?.role !== 'floor') return 'Selecione um piso de cômodo.';
  const region = state.regions[regionId];
  if (!region || region.floorId !== slab.floorId) return 'A região precisa ser do mesmo andar.';
  const ops: EditOp[] = [{ type: 'updateEntity', id: slabId, patch: { regionId } }];
  for (const e of Object.values(state.entities)) {
    if (e.parentId !== null || e.structure || e.floorId !== slab.floorId || e.regionId === regionId) continue;
    if (floorSlabsAt(state, slab.floorId, [e.transform.position[0], e.transform.position[2]]).some((s) => s.id === slabId)) {
      ops.push({ type: 'updateEntity', id: e.id, patch: { regionId } });
    }
  }
  return ops;
}

/**
 * Closes the opening that `pieceId` belongs to (VTT-032c): the two full-height side pieces are merged back, lintel and
 * sill are removed. The merged wall returns to the earlier cut it came from, if any. Returns one batch.
 */
export function closeOpeningOps(state: WorldState, pieceId: string): EditOp[] | string {
  const piece = state.entities[pieceId];
  const cut = piece?.structure?.role === 'wall' ? piece.structure.opening?.cut : undefined;
  if (!piece || !cut) return 'Esta parede não faz parte de uma porta ou janela.';
  const group = Object.values(state.entities).filter((e) => e.floorId === piece.floorId && e.structure?.opening?.cut === cut);
  const fullH = Math.max(...group.map((e) => (e.visual?.kind === 'procedural' ? e.visual.size[1] : 0)));
  const sides = group.filter((e) => e.transform.position[1] === 0 && e.visual?.kind === 'procedural' && e.visual.size[1] === fullH);
  if (sides.length !== 2) return 'Abertura incompleta: não dá para fechar automaticamente.';
  const ref = sides[0]!;
  let lo = Infinity;
  let hi = -Infinity;
  for (const s of sides) {
    const c = alongWall(ref, [s.transform.position[0], s.transform.position[2]]);
    const half = (s.visual as { size: Vec3 }).size[0] / 2;
    lo = Math.min(lo, c - half);
    hi = Math.max(hi, c + half);
  }
  const mid = (lo + hi) / 2;
  const ry = ref.transform.rotation[1];
  const [px, , pz] = ref.transform.position;
  const v = ref.visual as Extract<Entity['visual'], { kind: 'procedural' }>;
  const prev = ref.structure!.opening!.prev ?? [];
  const { opening: _o, ...structure } = ref.structure!;
  const ends = ref.structure!.ends;
  // Last opening closed: snap back to the exact original center (pieces carry rounded positions).
  const position: Vec3 =
    !prev.length && ends
      ? [r3((ends[0][0] + ends[1][0]) / 2), 0, r3((ends[0][1] + ends[1][1]) / 2)]
      : [r3(px + Math.cos(ry) * mid), 0, r3(pz - Math.sin(ry) * mid)];
  const merged: Entity = {
    ...JSON.parse(JSON.stringify(ref)),
    transform: { ...ref.transform, position },
    visual: { ...v, size: [r3(hi - lo), v.size[1], v.size[2]] },
    structure: prev.length ? { ...structure, opening: { cut: prev.at(-1)!, ...(prev.length > 1 ? { prev: prev.slice(0, -1) } : {}) } } : structure,
  };
  return [...group.filter((e) => e.id !== ref.id).map((e) => ({ type: 'removeEntity' as const, id: e.id })), { type: 'updateEntity', id: ref.id, patch: { transform: merged.transform, visual: merged.visual!, structure: merged.structure! } }];
}

export type TokenKind = 'character' | 'creature';

export interface TokenSpec {
  id: EntityId;
  kind: TokenKind;
  floorId: string;
  /** Floor-local position (m); y is ignored (tokens stand on the floor). */
  position: Vec3;
  name: string;
  size?: import('./map-rules.js').SizeCategory | undefined;
  hidden?: boolean | undefined;
  externalCharacterRef?: { system: string; id: string } | undefined;
  controlledBy?: string[] | undefined;
}

/**
 * A character or creature token (shared by the editor tools and the GM's live `placeToken`, UI-1e).
 * Creatures start hidden unless told otherwise; characters get a private inventory.
 */
export function tokenEntity(state: WorldState, spec: TokenSpec): Entity {
  const regionId = regionAt(state, spec.floorId, [spec.position[0], spec.position[2]]);
  const creature = spec.kind === 'creature';
  const entity: Entity = {
    id: spec.id,
    kind: 'character',
    name: spec.name,
    floorId: spec.floorId,
    parentId: null,
    transform: { position: [spec.position[0], 0, spec.position[2]], rotation: [0, 0, 0], scale: [1, 1, 1] },
    visual: creature
      ? { kind: 'procedural', shape: 'creature', size: [0.7, 2.1, 0.7], color: '#120d12' }
      : { kind: 'procedural', shape: 'miniature', size: [0.5, 1.7, 0.5], color: '#3f6e8c' },
    components: creature
      ? { creature: { size: spec.size ?? 'medio' }, movable: {} }
      : { container: { slots: ['inventory'], private: true }, movable: {}, creature: { size: spec.size ?? 'medio' } },
    gm: { hidden: spec.hidden ?? creature },
    ...(regionId ? { regionId } : {}),
  };
  if (spec.externalCharacterRef) entity.externalCharacterRef = { ...spec.externalCharacterRef };
  if (spec.controlledBy?.length) entity.controlledBy = [...spec.controlledBy];
  return entity;
}
