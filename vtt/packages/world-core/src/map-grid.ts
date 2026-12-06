import type { Entity, FloorId, Viewer, WorldState } from './model.js';
import { isLightOn } from './model.js';
import { standError, walkError } from './movement.js';
import { computeVisibleIds, isVisibleTo } from './projection.js';
import {
  cellCenter,
  cellKey,
  cellOf,
  lightLevelAt,
  SIZES,
  SQUARE_M,
  type Cell,
  type Footprint,
  type GridRules,
  type LightLevel,
  type Occupant,
  type SizeCategory,
} from './map-rules.js';

/**
 * Builds the book's grid rules for one floor from the world, *as the viewer knows it*: only what the viewer can
 * see blocks, slows or occupies (a player cannot probe hidden rooms or creatures through the rules). Works on
 * projected state too, so the client computes the same overlays the server validates.
 */

const inBox = (e: Entity, x: number, z: number): boolean => {
  if (!e.visual) return false;
  const [w, , d] = e.visual.size;
  const [sx, , sz] = e.transform.scale;
  const dx = x - e.transform.position[0];
  const dz = z - e.transform.position[2];
  const ry = e.transform.rotation[1];
  const lx = dx * Math.cos(ry) - dz * Math.sin(ry);
  const lz = dx * Math.sin(ry) + dz * Math.cos(ry);
  return Math.abs(lx) <= (w * sx) / 2 && Math.abs(lz) <= (d * sz) / 2;
};

export const sizeOf = (e: Entity): SizeCategory => e.components.creature?.size ?? 'medio';

/** Footprint of a character: centered on its position, side from its size category. */
export function footprintOf(state: WorldState, e: Entity): Footprint {
  const n = SIZES[sizeOf(e)].squares;
  const [x, , z] = e.transform.position;
  const half = ((n - 1) / 2) * SQUARE_M;
  const elevation = (state.floors.find((f) => f.id === e.floorId)?.elevation ?? 0) + e.transform.position[1];
  return { cell: cellOf(x - half, z - half), squares: n, elevation };
}

/** Player characters are one side; everything controlled only by the GM is the other. */
export const sideOf = (e: Entity): 'players' | 'gm' => ((e.controlledBy?.length ?? 0) > 0 ? 'players' : 'gm');

/** The world restricted to what the viewer can see (GM: everything). */
export function knownWorld(state: WorldState, viewer: Viewer): WorldState {
  if (viewer.role === 'gm') return state;
  const ids = computeVisibleIds(state, viewer);
  return { ...state, entities: Object.fromEntries(Object.entries(state.entities).filter(([id]) => ids.has(id))) };
}

/**
 * Book grid rules for one floor as the viewer knows it. `projected: true` when `state` is already the viewer's
 * projection (client side): nothing else is filtered.
 */
export function gridRulesFor(state: WorldState, viewer: Viewer, floorId: FloorId, mover?: Entity, opts: { projected?: boolean } = {}): GridRules {
  const known = opts.projected ? state : knownWorld(state, viewer);
  const asGm: Viewer = { userId: viewer.userId, role: 'gm' };
  const visible = Object.values(known.entities).filter((e) => e.floorId === floorId);
  const terrain = visible.filter((e) => e.components.terrain?.difficult);
  const characters = visible.filter((e) => e.kind === 'character' && !e.parentId && e.id !== mover?.id);
  const stand = new Map<string, boolean>();
  const occupants: Occupant[] = characters.map((e) => ({
    id: e.id,
    footprint: footprintOf(known, e),
    ally: mover ? sideOf(e) === sideOf(mover) : false,
    size: sizeOf(e),
  }));
  return {
    standable(c: Cell) {
      const k = cellKey(c);
      let v = stand.get(k);
      if (v === undefined) {
        v = !standError(known, asGm, floorId, cellCenter(c));
        stand.set(k, v);
      }
      return v;
    },
    open: (a, b) => !walkError(known, asGm, floorId, cellCenter(a), cellCenter(b)),
    difficult: (c) => {
      const [x, z] = cellCenter(c);
      return terrain.some((t) => inBox(t, x, z));
    },
    occupants,
  };
}

/** Light level at a character's square (scene preset + lamps that are on and visible to the viewer). */
export function lightAt(state: WorldState, viewer: Viewer, e: Entity, opts: { projected?: boolean } = {}): LightLevel {
  const floor = state.floors.find((f) => f.id === e.floorId);
  const lights = Object.values(state.entities)
    .filter((l) => l.components.light && isLightOn(l) && l.floorId === e.floorId && (opts.projected || isVisibleTo(state, l.id, viewer)))
    .map((l) => ({
      position: [l.transform.position[0], (floor?.elevation ?? 0) + l.transform.position[1] + l.components.light!.height, l.transform.position[2]] as const,
      range: l.components.light!.range,
    }));
  const p = [e.transform.position[0], (floor?.elevation ?? 0) + e.transform.position[1] + 1, e.transform.position[2]] as const;
  return lightLevelAt(p, state.settings.lighting ?? 'outdoor', lights);
}

