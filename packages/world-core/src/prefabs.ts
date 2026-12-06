import type { Entity, EntityId, FloorId, Vec3, WorldState } from './model.js';

/**
 * Prefabs v1 (VTT-033, docs/specs/EDITOR.md): a reusable entity subtree. Placement copies it (stamp); the placed root
 * keeps `prefabRef` for future "update instances". Region, control and character links are not part of a prefab.
 */
export interface PrefabV1 {
  format: 'prefab.v1';
  id: string;
  name: string;
  version: number;
  /** Root first (parentId null, position at origin); local ids. */
  entities: Entity[];
}

export const MAX_PREFAB_ENTITIES = 500;

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

export function extractPrefab(state: WorldState, rootId: string, meta: { id: string; name: string; version: number }): PrefabV1 | string {
  const root = state.entities[rootId];
  if (!root) return 'Objeto não encontrado.';
  if (root.parentId !== null) return 'Só objetos raiz podem virar prefab.';
  if (root.structure) return 'Estrutura (paredes/pisos) não pode virar prefab.';
  const ids = [rootId];
  for (let i = 0; i < ids.length; i++) for (const e of Object.values(state.entities)) if (e.parentId === ids[i]) ids.push(e.id);
  if (ids.length > MAX_PREFAB_ENTITIES) return 'Objeto grande demais para prefab.';
  // Parts of a placed instance are `root--<localId>`: store them by local id so new versions keep matching ids.
  const prefix = `${rootId}--`;
  const local = new Map<string, string>();
  for (const id of ids) {
    const l = id.startsWith(prefix) ? id.slice(prefix.length) : id;
    local.set(id, [...local.values()].includes(l) ? id : l);
  }
  const loc = (id: string) => local.get(id) ?? id;
  const inside = new Set(ids);
  const entities = ids.map((id) => {
    const e = clone(state.entities[id]!);
    e.id = loc(id);
    if (e.parentId !== null) e.parentId = loc(e.parentId);
    delete e.regionId;
    delete e.controlledBy;
    delete e.externalCharacterRef;
    delete e.prefabRef;
    e.floorId = root.floorId;
    const cover = e.components.container?.coveredBy;
    if (cover) e.components.container!.coveredBy = cover.filter((c) => inside.has(c)).map(loc);
    const key = e.components.lockable?.keyItemId;
    if (key && !inside.has(key)) delete e.components.lockable!.keyItemId; // external key: re-link after placing
    else if (key) e.components.lockable!.keyItemId = loc(key);
    return e;
  });
  entities[0]!.transform.position = [0, 0, 0];
  return { format: 'prefab.v1', id: meta.id, name: meta.name, version: meta.version, entities };
}

export interface PlaceOptions {
  rootId: string;
  floorId: FloorId;
  position: Vec3;
  regionId?: string;
}

/** Copies a prefab into new entities: ids `rootId` and `rootId--<localId>`, internal references remapped. */
export function instantiatePrefab(prefab: PrefabV1, opts: PlaceOptions): Entity[] {
  const map = new Map(prefab.entities.map((e, i) => [e.id, i === 0 ? opts.rootId : `${opts.rootId}--${e.id}`]));
  return prefab.entities.map((src, i) => {
    const e = clone(src);
    e.id = map.get(src.id)!;
    e.floorId = opts.floorId;
    if (i === 0) {
      e.parentId = null;
      e.transform.position = [...opts.position];
      e.prefabRef = { id: prefab.id, version: prefab.version };
      if (opts.regionId) e.regionId = opts.regionId;
    } else {
      e.parentId = map.get(e.parentId!) ?? opts.rootId;
    }
    const cover = e.components.container?.coveredBy;
    if (cover) e.components.container!.coveredBy = cover.map((c) => map.get(c) ?? c);
    const key = e.components.lockable?.keyItemId;
    if (key) e.components.lockable!.keyItemId = map.get(key) ?? key;
    return e;
  });
}

/**
 * Rebuilds placed instances of `prefab` that carry an older version (VTT-033b, docs/specs/EDITOR.md "Prefabs").
 * Kept per instance: root transform, floor, name, region and GM data; per part with the same local id: open/locked
 * state and GM data. Contents added after placement stay (moved to the root spot if their holder part is gone).
 * Parts dropped from the definition disappear and references to them are cleared.
 */
export function updatePrefabInstances(state: WorldState, prefab: PrefabV1): { state: WorldState; updated: EntityId[] } {
  const roots = Object.values(state.entities).filter((e) => e.parentId === null && e.prefabRef?.id === prefab.id && e.prefabRef.version < prefab.version);
  if (roots.length === 0) return { state, updated: [] };
  const entities = { ...state.entities };
  const removed = new Set<EntityId>();
  for (const root of roots) {
    const subtree = [root.id];
    for (let i = 0; i < subtree.length; i++) for (const e of Object.values(state.entities)) if (e.parentId === subtree[i]) subtree.push(e.id);
    const opts: PlaceOptions = { rootId: root.id, floorId: root.floorId, position: root.transform.position };
    if (root.regionId) opts.regionId = root.regionId;
    const fresh = instantiatePrefab(prefab, opts);
    const freshIds = new Set(fresh.map((e) => e.id));
    for (const e of fresh) {
      const old = state.entities[e.id];
      if (e.id === root.id) {
        e.transform = clone(root.transform);
        e.name = root.name;
        e.gm = clone(root.gm);
      } else if (old) {
        if (old.components.openable && e.components.openable) e.components.openable.isOpen = old.components.openable.isOpen;
        if (old.components.lockable && e.components.lockable) e.components.lockable.locked = old.components.lockable.locked;
        e.gm = clone(old.gm);
      }
    }
    const prefix = `${root.id}--`;
    for (const id of subtree) {
      if (freshIds.has(id)) continue;
      if (id.startsWith(prefix)) {
        delete entities[id];
        removed.add(id);
        continue;
      }
      const kept = state.entities[id]!;
      const parentOk = kept.parentId !== null && (freshIds.has(kept.parentId) || !kept.parentId.startsWith(prefix));
      if (!parentOk) {
        const { slot: _slot, ...rest } = kept;
        entities[id] = { ...rest, parentId: null, transform: { ...kept.transform, position: [...root.transform.position] } };
        if (root.regionId) entities[id]!.regionId = root.regionId;
      }
    }
    for (const e of fresh) entities[e.id] = e;
  }
  for (const [id, e] of Object.entries(entities)) {
    const cover = e.components.container?.coveredBy;
    const key = e.components.lockable?.keyItemId;
    if (cover?.some((c) => removed.has(c)) || (key && removed.has(key))) {
      const copy = clone(e);
      if (copy.components.container?.coveredBy) copy.components.container.coveredBy = copy.components.container.coveredBy.filter((c) => !removed.has(c));
      if (copy.components.lockable?.keyItemId && removed.has(copy.components.lockable.keyItemId)) delete copy.components.lockable.keyItemId;
      entities[id] = copy;
    }
  }
  return { state: { ...state, entities }, updated: roots.map((r) => r.id) };
}
