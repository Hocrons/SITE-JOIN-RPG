import type { Entity, Floor, FloorId, Vec3, WorldState } from './model.js';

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
}

export function buildWall(id: string, floorId: FloorId, a: Point2, b: Point2, opts: WallOptions): Entity | string {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const length = Math.hypot(dx, dz);
  if (length < 0.2) return 'Parede curta demais (mínimo 0,2 m).';
  const e: Entity = {
    ...base(id, floorId, 'Parede'),
    transform: { position: [r3((a[0] + b[0]) / 2), 0, r3((a[1] + b[1]) / 2)], rotation: [0, r3(-Math.atan2(dz, dx)), 0], scale: [1, 1, 1] },
    visual: { kind: 'procedural', shape: 'box', size: [r3(length), opts.height, WALL_THICKNESS], color: opts.exteriorNormal ? EXTERIOR_COLOR : INTERIOR_COLOR },
    structure: opts.exteriorNormal ? { role: 'wall', exteriorNormal: opts.exteriorNormal } : { role: 'wall' },
  };
  if (opts.regionId) e.regionId = opts.regionId;
  return e;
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
  for (const e of Object.values(state.entities)) {
    if (e.floorId !== floorId || e.structure?.role !== 'floor' || !e.regionId || e.visual?.kind !== 'procedural') continue;
    const ry = e.transform.rotation[1];
    const dx = point[0] - e.transform.position[0];
    const dz = point[1] - e.transform.position[2];
    const lx = dx * Math.cos(ry) - dz * Math.sin(ry);
    const lz = dx * Math.sin(ry) + dz * Math.cos(ry);
    const [w, , d] = e.visual.size;
    if (Math.abs(lx) <= w / 2 && Math.abs(lz) <= d / 2) return e.regionId;
  }
  return undefined;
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
    structure: { role: 'stairs' },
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
