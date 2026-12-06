import type { Entity, EntityId, Floor, Region, Vec3, WorldState } from './model.js';
import { regionAt } from './builders.js';
import { validateWorld, type ValidationIssue } from './validate.js';

/** Authoring operations applied to a GM draft (docs/specs/EDITOR.md). Never sent over the realtime socket. */
export type EntityPatch = Partial<
  Pick<Entity, 'name' | 'kind' | 'floorId' | 'transform' | 'visual' | 'prefabRef' | 'structure' | 'components' | 'gm' | 'regionId' | 'controlledBy' | 'externalCharacterRef'>
>;

export type EditOp =
  | { type: 'addEntity'; entity: Entity }
  | { type: 'updateEntity'; id: EntityId; patch: EntityPatch }
  | { type: 'removeEntity'; id: EntityId }
  | { type: 'duplicateEntity'; id: EntityId; newId: EntityId }
  | { type: 'replaceWorld'; state: WorldState }
  | { type: 'addRegion'; region: Region }
  | { type: 'updateRegion'; id: string; patch: Partial<Pick<Region, 'name' | 'revealedTo'>> }
  /** Height changes shift the elevation of every floor above by the same delta. */
  | { type: 'updateFloor'; id: string; patch: Partial<Pick<Floor, 'name' | 'height'>> }
  /**
   * Outliner drag (VTT-036b): an item into a container (first slot), or any non-structure object out to the floor as
   * a root at its current world spot (`floorId` defaults to its floor).
   */
  | { type: 'reparent'; id: EntityId; parentId: EntityId | null; floorId?: string }
  /** Only regions no entity uses. */
  | { type: 'removeRegion'; id: string }
  | { type: 'addFloor'; floor: Floor }
  | { type: 'updateSettings'; patch: Partial<WorldState['settings']> }
  /** Removes the top floor with all its entities and regions. */
  | { type: 'removeFloor'; id: string }
  | { type: 'batch'; ops: EditOp[] };

export type EditResult =
  | { ok: true; state: WorldState }
  | { ok: false; message: string; issues?: ValidationIssue[] };

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** Places a duplicated root beside the original: its footprint width plus a 0.25 m gap (0.5 m without a visual). */
function duplicateOffset(e: Entity): number {
  if (!e.visual) return 0.5;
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
      const target = state.floors.find((f) => f.id === op.id);
      if (!target) return 'Andar não encontrado.';
      if (op.patch.height !== undefined && !(op.patch.height >= 2 && op.patch.height <= 20)) return 'Pé-direito deve ficar entre 2 e 20 m.';
      const delta = op.patch.height !== undefined ? op.patch.height - target.height : 0;
      const floors = state.floors.map((f) =>
        f.id === op.id ? { ...f, ...clone(op.patch) } : f.index > target.index && delta ? { ...f, elevation: Math.round((f.elevation + delta) * 1000) / 1000 } : f,
      );
      return { ...state, floors };
    }
    case 'reparent':
      return reparent(state, op.id, op.parentId, op.floorId);
    case 'removeRegion': {
      if (!state.regions[op.id]) return 'Região não encontrada.';
      if (Object.values(state.entities).some((e) => e.regionId === op.id)) return 'A região ainda tem cômodos ou objetos.';
      const { [op.id]: _gone, ...regions } = state.regions;
      return { ...state, regions };
    }
    case 'updateSettings':
      return { ...state, settings: { ...state.settings, ...op.patch } };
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
      if (op.patch.externalCharacterRef === undefined && 'externalCharacterRef' in op.patch) delete next.externalCharacterRef;
      if (op.patch.controlledBy === undefined && 'controlledBy' in op.patch) delete next.controlledBy;
      // Wall end points follow the wall when only its transform changes (VTT-032c).
      if (op.patch.transform && !op.patch.structure && e.structure?.ends) next.structure = { ...e.structure, ends: moveEnds(e, next) };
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

/** Applies the rigid motion between two transforms (Y rotation + XZ translation) to the stored wall ends. */
function moveEnds(before: Entity, after: Entity): [[number, number], [number, number]] {
  const d = after.transform.rotation[1] - before.transform.rotation[1];
  const [bx, , bz] = before.transform.position;
  const [ax, , az] = after.transform.position;
  const cos = Math.cos(d);
  const sin = Math.sin(d);
  const r3 = (n: number) => Math.round(n * 1000) / 1000 || 0;
  const map = ([x, z]: [number, number]): [number, number] => {
    const ox = x - bx;
    const oz = z - bz;
    return [r3(ax + ox * cos + oz * sin), r3(az - ox * sin + oz * cos)];
  };
  return [map(before.structure!.ends![0]), map(before.structure!.ends![1])];
}

/** Floor-local position and Y rotation of an entity, composing its ancestors' transforms (Y rotations only). */
function worldSpot(state: WorldState, id: EntityId): { position: Vec3; rotationY: number } {
  const chain: Entity[] = [];
  for (let e = state.entities[id]; e; e = e.parentId ? state.entities[e.parentId] : undefined) chain.unshift(e);
  let [x, y, z] = [0, 0, 0];
  let ry = 0;
  for (const e of chain) {
    const [lx, ly, lz] = e.transform.position;
    x += lx * Math.cos(ry) + lz * Math.sin(ry);
    z += -lx * Math.sin(ry) + lz * Math.cos(ry);
    y += ly;
    ry += e.transform.rotation[1];
  }
  const r3 = (n: number) => Math.round(n * 1000) / 1000 || 0;
  return { position: [r3(x), 0, r3(z)], rotationY: ry };
}

function reparent(state: WorldState, id: EntityId, parentId: EntityId | null, floorId?: string): WorldState | string {
  const e = state.entities[id];
  if (!e) return 'Entidade não encontrada.';
  if (e.structure || e.kind === 'character') return 'Estruturas e personagens não mudam de lugar na hierarquia.';
  const sub = descendants(state, id);
  const entities = { ...state.entities };
  let next: Entity;
  if (parentId === null) {
    const floor = floorId ?? e.floorId;
    if (!state.floors.some((f) => f.id === floor)) return 'Andar não encontrado.';
    if (e.parentId === null && floor === e.floorId) return 'Já está solto no andar.';
    const spot = worldSpot(state, id);
    let root = state.entities[id]!;
    while (root.parentId && state.entities[root.parentId]) root = state.entities[root.parentId]!;
    const { slot: _slot, regionId: _r, ...rest } = e;
    next = { ...rest, parentId: null, floorId: floor, transform: { ...e.transform, position: spot.position, rotation: [0, spot.rotationY, 0] } };
    const region = regionAt(state, floor, [spot.position[0], spot.position[2]]) ?? (floor === root.floorId ? root.regionId : undefined);
    if (region) next.regionId = region;
  } else {
    const parent = state.entities[parentId];
    if (!parent) return 'Destino não encontrado.';
    if (sub.includes(parentId)) return 'Não dá para guardar um objeto dentro dele mesmo.';
    const slot = parent.components.container?.slots[0];
    if (!slot) return 'O destino não é um recipiente.';
    if (e.kind !== 'item') return 'Só itens podem ser guardados em recipientes.';
    const { regionId: _r, ...rest } = e;
    next = { ...rest, parentId, slot, floorId: parent.floorId, transform: { ...e.transform, position: [0, 0.02, 0], rotation: [0, 0, 0] } };
  }
  entities[id] = next;
  for (const d of sub) if (d !== id && entities[d]!.floorId !== next.floorId) entities[d] = { ...entities[d]!, floorId: next.floorId };
  return { ...state, entities };
}
