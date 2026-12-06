import type { CombatState, Entity, EntityId, Region, Viewer, WorldState, Floor, WorldSettings, GmData } from './model.js';

/** Entity as delivered to a viewer. `gm` is present only for GM viewers. */
export type ProjectedEntity = Omit<Entity, 'gm'> & { gm?: GmData };

export interface ProjectedRegion {
  id: string;
  floorId: string;
  name: string;
  /** GM only: who can see it. */
  revealedTo?: Region['revealedTo'];
}

export interface ProjectedWorld {
  id: string;
  revision: number;
  viewer: Viewer;
  floors: Floor[];
  entities: Record<EntityId, ProjectedEntity>;
  regions: Record<string, ProjectedRegion>;
  settings: WorldSettings;
  combat?: CombatState;
}

/** Whose turn is public; budgets and spent meters only for characters the viewer controls (GM: all). */
export function projectCombat(state: WorldState, viewer: Viewer, visible: Set<EntityId>): CombatState | undefined {
  const c = state.combat;
  if (!c) return undefined;
  if (viewer.role === 'gm') return clone(c);
  const mine = Object.values(state.entities).filter((e) => visible.has(e.id) && e.controlledBy?.includes(viewer.userId));
  const refs = new Set(mine.map((e) => e.externalCharacterRef?.id).filter((x): x is string => !!x));
  return {
    active: c.active,
    round: c.round,
    turnRef: c.turnRef,
    deslocamentoM: Object.fromEntries(Object.entries(c.deslocamentoM).filter(([k]) => refs.has(k))),
    spentM: Object.fromEntries(Object.entries(c.spentM).filter(([k]) => mine.some((e) => e.id === k))),
  };
}

export function isRegionRevealedTo(region: Region | undefined, viewer: Viewer): boolean {
  if (viewer.role === 'gm') return true;
  if (!region) return false;
  return region.revealedTo === 'all' || region.revealedTo.includes(viewer.userId);
}

/** A container is closed if it is itself a closed openable, or all of its covering parts are closed. */
export function isContainerClosed(state: WorldState, entity: Entity): boolean {
  const openable = entity.components.openable;
  if (openable && !openable.isOpen) return true;
  const covers = entity.components.container?.coveredBy;
  if (covers && covers.length > 0) {
    return !covers.some((id) => state.entities[id]?.components.openable?.isOpen === true);
  }
  return false;
}

function isControlledBy(entity: Entity, viewer: Viewer): boolean {
  return entity.controlledBy?.includes(viewer.userId) ?? false;
}

/**
 * Computes the set of entity IDs a viewer is authorized to know about.
 * This is the single choke point for narrative secrecy (ADR-0002, docs/specs/VISIBILITY.md).
 */
export function computeVisibleIds(state: WorldState, viewer: Viewer): Set<EntityId> {
  const visible = new Set<EntityId>();
  if (viewer.role === 'gm') {
    for (const id of Object.keys(state.entities)) visible.add(id);
    return visible;
  }

  const memo = new Map<EntityId, boolean>();
  const visiting = new Set<EntityId>();

  const check = (entity: Entity): boolean => {
    const cached = memo.get(entity.id);
    if (cached !== undefined) return cached;
    if (visiting.has(entity.id)) return false; // cycle: treat as hidden (validateWorld reports it)
    visiting.add(entity.id);
    const result = evaluate(entity);
    visiting.delete(entity.id);
    memo.set(entity.id, result);
    return result;
  };

  const evaluate = (entity: Entity): boolean => {
    const gm = entity.gm;
    if (gm.hidden && !(gm.revealedTo?.includes(viewer.userId) ?? false)) return false;

    if (entity.regionId && !isControlledBy(entity, viewer)) {
      const revealed = isRegionRevealedTo(state.regions[entity.regionId], viewer);
      const structureExempt = entity.kind === 'structure' && !state.settings.structureConfidential;
      if (!revealed && !structureExempt) return false;
    }

    if (entity.parentId !== null) {
      const parent = state.entities[entity.parentId];
      if (!parent || !check(parent)) return false;
      if (entity.slot !== undefined) {
        if (isContainerClosed(state, parent)) return false;
        if (parent.components.container?.private && !isControlledBy(parent, viewer)) return false;
      }
    }
    return true;
  };

  for (const entity of Object.values(state.entities)) {
    if (check(entity)) visible.add(entity.id);
  }
  return visible;
}

export function isVisibleTo(state: WorldState, entityId: EntityId, viewer: Viewer): boolean {
  if (!state.entities[entityId]) return false;
  return computeVisibleIds(state, viewer).has(entityId);
}

/** State is plain JSON data; a JSON round-trip is a safe deep copy without DOM/Node typings. */
function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function projectEntity(state: WorldState, entity: Entity, viewer: Viewer): ProjectedEntity {
  const copy = clone(entity) as ProjectedEntity;
  if (viewer.role !== 'gm') {
    delete copy.gm;
    delete copy.prefabRef;
    // Non-confidential structure of an unrevealed region is sent, but the region ID itself is secret.
    if (copy.regionId && !isRegionRevealedTo(state.regions[copy.regionId], viewer)) delete copy.regionId;
  }
  return copy;
}

/** Returns the world as the viewer is allowed to know it. Output is safe to serialize to that viewer. */
export function projectWorld(state: WorldState, viewer: Viewer): ProjectedWorld {
  const visibleIds = computeVisibleIds(state, viewer);
  const entities: Record<EntityId, ProjectedEntity> = {};
  for (const id of visibleIds) {
    const entity = state.entities[id];
    if (entity) entities[id] = projectEntity(state, entity, viewer);
  }

  const regions: Record<string, ProjectedRegion> = {};
  for (const region of Object.values(state.regions)) {
    if (viewer.role === 'gm') {
      regions[region.id] = clone(region);
    } else if (isRegionRevealedTo(region, viewer)) {
      regions[region.id] = { id: region.id, floorId: region.floorId, name: region.name };
    }
  }

  return {
    id: state.id,
    revision: state.revision,
    viewer: { ...viewer },
    floors: clone(state.floors),
    entities,
    regions,
    settings: { ...state.settings },
    ...(state.combat ? { combat: projectCombat(state, viewer, visibleIds) } : {}),
  };
}
