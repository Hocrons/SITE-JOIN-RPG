import type { Entity, EntityId, Floor, Region, WorldState } from './model.js';
import { validateWorld, type ValidationIssue } from './validate.js';

/** Authoring operations applied to a GM draft (docs/specs/EDITOR.md). Never sent over the realtime socket. */
export type EntityPatch = Partial<
  Pick<Entity, 'name' | 'kind' | 'floorId' | 'transform' | 'visual' | 'prefabRef' | 'structure' | 'components' | 'gm' | 'regionId'>
>;

export type EditOp =
  | { type: 'addEntity'; entity: Entity }
  | { type: 'updateEntity'; id: EntityId; patch: EntityPatch }
  | { type: 'removeEntity'; id: EntityId }
  | { type: 'duplicateEntity'; id: EntityId; newId: EntityId }
  | { type: 'replaceWorld'; state: WorldState }
  | { type: 'addRegion'; region: Region }
  | { type: 'updateRegion'; id: string; patch: Partial<Pick<Region, 'name' | 'revealedTo'>> }
  | { type: 'updateFloor'; id: string; patch: Partial<Pick<Floor, 'name'>> }
  | { type: 'addFloor'; floor: Floor }
  /** Removes the top floor with all its entities and regions. */
  | { type: 'removeFloor'; id: string }
  | { type: 'batch'; ops: EditOp[] };

export type EditResult =
  | { ok: true; state: WorldState }
  | { ok: false; message: string; issues?: ValidationIssue[] };

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** Places a duplicated root beside the original: its footprint width plus a 0.25 m gap (0.5 m without a visual). */
function duplicateOffset(e: Entity): number {
  if (e.visual?.kind !== 'procedural') return 0.5;
  const [x, , z] = e.visual.size;
  return Math.round((Math.max(x * e.transform.scale[0], z * e.transform.scale[2]) + 0.25) * 100) / 100;
}

function descendants(state: WorldState, rootId: EntityId): EntityId[] {
  const out = [rootId];
  for (let i = 0; i < out.length; i++) {
    for (const e of Object.values(state.entities)) if (e.parentId === out[i]) out.push(e.id);
  }
  return out;
}

function apply(state: WorldState, op: EditOp): WorldState | string {
  switch (op.type) {
    case 'replaceWorld':
      return clone(op.state);
    case 'addRegion': {
      if (state.regions[op.region.id]) return `Já existe uma região com id ${op.region.id}.`;
      if (!state.floors.some((f) => f.id === op.region.floorId)) return 'Andar inexistente.';
      return { ...state, regions: { ...state.regions, [op.region.id]: clone(op.region) } };
    }
    case 'updateRegion': {
      const r = state.regions[op.id];
      if (!r) return 'Região não encontrada.';
      return { ...state, regions: { ...state.regions, [op.id]: { ...r, ...clone(op.patch) } } };
    }
    case 'updateFloor': {
      if (!state.floors.some((f) => f.id === op.id)) return 'Andar não encontrado.';
      return { ...state, floors: state.floors.map((f) => (f.id === op.id ? { ...f, ...clone(op.patch) } : f)) };
    }
    case 'addFloor': {
      if (state.floors.some((f) => f.id === op.floor.id || f.index === op.floor.index)) return 'Já existe um andar com esse id ou índice.';
      return { ...state, floors: [...state.floors, clone(op.floor)] };
    }
    case 'removeFloor': {
      if (state.floors.length <= 1) return 'A cena precisa de pelo menos um andar.';
      const top = state.floors.reduce((a, b) => (b.index > a.index ? b : a));
      if (top.id !== op.id) return 'Só o andar mais alto pode ser removido.';
      const entities = Object.fromEntries(Object.entries(state.entities).filter(([, e]) => e.floorId !== op.id));
      const regions = Object.fromEntries(Object.entries(state.regions).filter(([, r]) => r.floorId !== op.id));
      return { ...state, floors: state.floors.filter((f) => f.id !== op.id), entities, regions };
    }
    case 'batch': {
      let cur = state;
      for (const inner of op.ops) {
        const next = apply(cur, inner);
        if (typeof next === 'string') return next;
        cur = next;
      }
      return cur;
    }
    case 'addEntity': {
      if (state.entities[op.entity.id]) return `Já existe uma entidade com id ${op.entity.id}.`;
      return { ...state, entities: { ...state.entities, [op.entity.id]: clone(op.entity) } };
    }
    case 'updateEntity': {
      const e = state.entities[op.id];
      if (!e) return 'Entidade não encontrada.';
      const next: Entity = { ...e, ...clone(op.patch) };
      if (op.patch.regionId === undefined && 'regionId' in op.patch) delete next.regionId;
      return { ...state, entities: { ...state.entities, [op.id]: next } };
    }
    case 'removeEntity': {
      if (!state.entities[op.id]) return 'Entidade não encontrada.';
      const gone = new Set(descendants(state, op.id));
      const entities: WorldState['entities'] = {};
      for (const e of Object.values(state.entities)) {
        if (gone.has(e.id)) continue;
        let next = e;
        const cover = e.components.container?.coveredBy;
        if (cover?.some((c) => gone.has(c))) {
          next = clone(next);
          next.components.container!.coveredBy = cover.filter((c) => !gone.has(c));
        }
        const key = e.components.lockable?.keyItemId;
        if (key && gone.has(key)) {
          next = next === e ? clone(next) : next;
          delete next.components.lockable!.keyItemId;
        }
        entities[e.id] = next;
      }
      return { ...state, entities };
    }
    case 'duplicateEntity': {
      const src = state.entities[op.id];
      if (!src) return 'Entidade não encontrada.';
      const ids = descendants(state, op.id);
      const map = new Map(ids.map((id) => [id, id === op.id ? op.newId : `${op.newId}--${id}`]));
      const entities = { ...state.entities };
      for (const id of ids) {
        const copy = clone(state.entities[id]!);
        copy.id = map.get(id)!;
        if (id !== op.id) copy.parentId = map.get(copy.parentId!)!;
        else if (copy.parentId === null) copy.transform.position[0] += duplicateOffset(copy);
        const cover = copy.components.container?.coveredBy;
        if (cover) copy.components.container!.coveredBy = cover.map((c) => map.get(c) ?? c);
        if (entities[copy.id]) return `Já existe uma entidade com id ${copy.id}.`;
        entities[copy.id] = copy;
      }
      return { ...state, entities };
    }
  }
}

/** Applies an edit immutably; rejects it (state unchanged) if the result fails integrity validation. */
export function applyEdit(state: WorldState, op: EditOp): EditResult {
  const next = apply(state, op);
  if (typeof next === 'string') return { ok: false, message: next };
  const issues = validateWorld(next);
  if (issues.length > 0) return { ok: false, message: `Edição inválida: ${issues[0]!.message}`, issues };
  return { ok: true, state: next };
}
