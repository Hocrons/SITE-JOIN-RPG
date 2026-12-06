import type { Entity, FloorId, Vec3, WorldState } from './model.js';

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
  const inside = new Set(ids);
  const entities = ids.map((id) => {
    const e = clone(state.entities[id]!);
    delete e.regionId;
    delete e.controlledBy;
    delete e.externalCharacterRef;
    delete e.prefabRef;
    e.floorId = root.floorId;
    const cover = e.components.container?.coveredBy;
    if (cover) e.components.container!.coveredBy = cover.filter((c) => inside.has(c));
    const key = e.components.lockable?.keyItemId;
    if (key && !inside.has(key)) delete e.components.lockable!.keyItemId; // external key: re-link after placing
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
