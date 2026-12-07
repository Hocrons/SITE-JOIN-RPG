import {
  alongWall,
  buildFloorSlab,
  buildStairs,
  buildWall,
  cutOpening,
  nextFloor,
  outwardNormal,
  regionAt,
  snapToWallEnd,
  type EditOp,
  type Entity,
  type OpeningKind,
  type Point2,
  type Vec3,
  type WorldState,
} from '@vtt/world-core';

export const WALL_END_SNAP_M = 0.2;

/** Structure builder tools (VTT-032, docs/specs/EDITOR.md). Each returns one edit op (one undo step) or an error. */
export type BuildTool = 'wall' | 'room' | 'door' | 'window' | 'stairs' | 'light' | 'character' | 'creature' | 'terrain';
export const NEW_REGION = '__new__';

export type IdFactory = (prefix: string) => string;

export const randomIds: IdFactory = (prefix) => `${prefix}-${Date.now().toString(36)}${Math.floor(Math.random() * 46656).toString(36)}`;

function slabCentroid(draft: WorldState, floorId: string): Point2 {
  const slabs = Object.values(draft.entities).filter((e) => e.floorId === floorId && e.structure?.role === 'floor');
  if (slabs.length === 0) return [0, 0];
  const sx = slabs.reduce((s, e) => s + e.transform.position[0], 0);
  const sz = slabs.reduce((s, e) => s + e.transform.position[2], 0);
  return [sx / slabs.length, sz / slabs.length];
}

export function wallOp(draft: WorldState, floorId: string, a: Point2, b: Point2, exterior: boolean, ids: IdFactory = randomIds): EditOp | string {
  const floor = draft.floors.find((f) => f.id === floorId);
  if (!floor) return 'Andar inexistente.';
  // Corner joins (VTT-032c): ends near an existing wall end snap onto it (below the 0.25 m grid step).
  a = snapToWallEnd(draft, floorId, a, WALL_END_SNAP_M);
  b = snapToWallEnd(draft, floorId, b, WALL_END_SNAP_M);
  const wall = buildWall(ids('wall'), floorId, a, b, {
    height: floor.height,
    ...(exterior ? { exteriorNormal: outwardNormal(a, b, slabCentroid(draft, floorId)) } : {}),
  });
  return typeof wall === 'string' ? wall : { type: 'addEntity', entity: wall };
}

export function roomOp(draft: WorldState, floorId: string, c0: Point2, c1: Point2, regionChoice: string, ids: IdFactory = randomIds): EditOp | string {
  const ops: EditOp[] = [];
  let regionId = regionChoice;
  if (regionChoice === NEW_REGION) {
    regionId = ids('r');
    const count = Object.values(draft.regions).filter((r) => r.floorId === floorId).length;
    // Secrecy-safe default: new rooms start hidden from players.
    ops.push({ type: 'addRegion', region: { id: regionId, floorId, name: `Cômodo ${count + 1}`, revealedTo: [] } });
  }
  const slab = buildFloorSlab(ids('slab'), floorId, c0, c1, regionId || undefined);
  if (typeof slab === 'string') return slab;
  ops.push({ type: 'addEntity', entity: slab });
  return { type: 'batch', ops };
}

export function openingOp(draft: WorldState, wallId: string, point: Point2, kind: OpeningKind, snapStep: number | null, ids: IdFactory = randomIds): EditOp | string {
  const wall = draft.entities[wallId];
  if (!wall) return 'Parede não encontrada.';
  let along = alongWall(wall, point);
  if (snapStep) along = Math.round(along / snapStep) * snapStep;
  const prefix = ids(kind === 'door' ? 'door' : 'win');
  const pieces = cutOpening(wall, along, kind, (i) => `${prefix}-${i}`);
  if (typeof pieces === 'string') return pieces;
  return { type: 'batch', ops: [{ type: 'removeEntity', id: wallId }, ...pieces.map((entity) => ({ type: 'addEntity' as const, entity }))] };
}

export function stairsOp(draft: WorldState, floorId: string, a: Point2, b: Point2, ids: IdFactory = randomIds): EditOp | string {
  const floor = draft.floors.find((f) => f.id === floorId);
  if (!floor) return 'Andar inexistente.';
  const parts = buildStairs(ids('stairs'), floorId, a, b, floor.height, regionAt(draft, floorId, a));
  if (typeof parts === 'string') return parts;
  return { type: 'batch', ops: parts.map((entity) => ({ type: 'addEntity' as const, entity })) };
}

/** New floor on top of the highest one, with a hidden region so new rooms start secret. */
export function addFloorOp(draft: WorldState, ids: IdFactory = randomIds): { op: EditOp; floorIndex: number } {
  const floor = nextFloor(draft, ids('floor'));
  return { op: { type: 'addFloor', floor }, floorIndex: floor.index };
}

/** A switchable floor lamp at the clicked point, in the room under it (VTT-037). */
/** Book map pieces placed by a click: a player-character token, a hidden creature, or a difficult-terrain area (3×3 m). */
export function mapPieceOp(draft: WorldState, floorId: string, p: Point2, kind: 'character' | 'creature' | 'terrain', ids: IdFactory = randomIds): { op: EditOp; id: string } {
  const id = ids(kind === 'terrain' ? 'terreno' : kind === 'creature' ? 'criatura' : 'personagem');
  const regionId = regionAt(draft, floorId, p);
  const base = { id, floorId, parentId: null, transform: { position: [p[0], 0, p[1]] as Vec3, rotation: [0, 0, 0] as Vec3, scale: [1, 1, 1] as Vec3 }, ...(regionId ? { regionId } : {}) };
  const entity: Entity =
    kind === 'terrain'
      ? { ...base, kind: 'prop', name: 'Terreno difícil', visual: { kind: 'procedural', shape: 'box', size: [3, 0.02, 3], color: '#5a3d22' }, components: { terrain: { difficult: true } }, gm: { hidden: false } }
      : kind === 'creature'
        ? { ...base, kind: 'character', name: 'Criatura', visual: { kind: 'procedural', shape: 'creature', size: [0.7, 2.1, 0.7], color: '#120d12' }, components: { creature: { size: 'medio' }, movable: {} }, gm: { hidden: true } }
        : { ...base, kind: 'character', name: 'Agente', visual: { kind: 'procedural', shape: 'miniature', size: [0.5, 1.7, 0.5], color: '#3f6e8c' }, components: { container: { slots: ['inventory'], private: true }, movable: {}, creature: { size: 'medio' } }, gm: { hidden: false } };
  return { op: { type: 'addEntity', entity }, id };
}

/**
 * Switchable lamp at `p`. `ceiling`: a pendant hanging from the ceiling (visual spans the floor height so the
 * origin stays on the floor and dragging keeps it hung); otherwise a floor lamp.
 */
export function lampOp(draft: WorldState, floorId: string, p: Point2, ids: IdFactory = randomIds, opts: { ceiling?: boolean } = {}): { op: EditOp; id: string } {
  const id = ids('lamp');
  const regionId = regionAt(draft, floorId, p);
  const ceilingHeight = draft.floors.find((f) => f.id === floorId)?.height ?? 3;
  const ceiling = opts.ceiling
    ? {
        visual: { kind: 'procedural', shape: 'pendant', size: [0.45, ceilingHeight, 0.45], color: '#2b2824' } satisfies Entity['visual'] as Entity['visual'],
        light: { color: '#ffd9a0', intensity: 7, range: 8, height: Math.max(0, ceilingHeight - 0.6) },
      }
    : null;
  const entity: Entity = {
    id,
    kind: 'prop',
    name: ceiling ? 'Lâmpada de teto' : 'Luminária',
    floorId,
    parentId: null,
    transform: { position: [p[0], 0, p[1]], rotation: [0, 0, 0], scale: [1, 1, 1] },
    visual: ceiling?.visual ?? { kind: 'procedural', shape: 'lamp', size: [0.35, 1.7, 0.35], color: '#3a332b' },
    components: { light: ceiling?.light ?? { color: '#ffb36b', intensity: 6, range: 7, height: 1.65 }, switchable: { on: true } },
    gm: { hidden: false },
    ...(regionId ? { regionId } : {}),
  };
  return { op: { type: 'addEntity', entity }, id };
}
