import type { Entity, EntityId, RegionId, UserId, Vec3, Viewer, WorldState } from './model.js';
import { isContainerClosed, isVisibleTo } from './projection.js';

export type WorldCommand =
  | { type: 'open'; entityId: EntityId; characterId?: EntityId }
  | { type: 'close'; entityId: EntityId }
  | { type: 'collect'; itemId: EntityId; characterId: EntityId }
  | { type: 'move'; entityId: EntityId; position: Vec3; rotationY?: number }
  | { type: 'setHidden'; entityId: EntityId; hidden: boolean }
  | { type: 'setRegionRevealed'; regionId: RegionId; revealedTo: 'all' | UserId[] }
  | { type: 'setLocked'; entityId: EntityId; locked: boolean };

export type CommandErrorCode = 'NOT_FOUND' | 'FORBIDDEN' | 'INVALID' | 'LOCKED' | 'CONFLICT';

export type CommandResult =
  | { ok: true; state: WorldState; changed: EntityId[]; regionsChanged: RegionId[] }
  | { ok: false; code: CommandErrorCode; message: string };

const GM_ONLY: ReadonlySet<WorldCommand['type']> = new Set(['setHidden', 'setRegionRevealed', 'setLocked']);

const fail = (code: CommandErrorCode, message: string): CommandResult => ({ ok: false, code, message });

/** Looks up a target the actor is allowed to know about. Hidden and missing targets are indistinguishable. */
function findVisible(state: WorldState, actor: Viewer, id: EntityId): Entity | undefined {
  const entity = state.entities[id];
  if (!entity || !isVisibleTo(state, id, actor)) return undefined;
  return entity;
}

function canControl(entity: Entity, actor: Viewer): boolean {
  return actor.role === 'gm' || (entity.controlledBy?.includes(actor.userId) ?? false);
}

function withEntities(state: WorldState, updated: Entity[]): WorldState {
  const entities = { ...state.entities };
  for (const e of updated) entities[e.id] = e;
  return { ...state, revision: state.revision + 1, entities };
}

function carries(state: WorldState, characterId: EntityId, itemId: EntityId): boolean {
  const item = state.entities[itemId];
  return item?.parentId === characterId && item.slot === 'inventory';
}

/**
 * Validates and applies a command. Pure: returns a new state or an error, never mutates the input.
 * The server must serialize calls per scene; this function assumes exclusive access to `state`.
 */
export function applyCommand(state: WorldState, actor: Viewer, cmd: WorldCommand): CommandResult {
  if (GM_ONLY.has(cmd.type) && actor.role !== 'gm') {
    return fail('FORBIDDEN', 'Apenas o mestre pode executar este comando.');
  }

  switch (cmd.type) {
    case 'open':
    case 'close': {
      const target = findVisible(state, actor, cmd.entityId);
      if (!target) return fail('NOT_FOUND', 'Objeto não encontrado.');
      const openable = target.components.openable;
      if (!openable) return fail('INVALID', 'Este objeto não abre.');
      const wantOpen = cmd.type === 'open';
      if (openable.isOpen === wantOpen) return fail('CONFLICT', wantOpen ? 'Já está aberto.' : 'Já está fechado.');

      let lockable = target.components.lockable;
      if (wantOpen && lockable?.locked) {
        const character = cmd.characterId ? findVisible(state, actor, cmd.characterId) : undefined;
        const hasKey =
          actor.role !== 'gm' &&
          character !== undefined &&
          canControl(character, actor) &&
          lockable.keyItemId !== undefined &&
          carries(state, character.id, lockable.keyItemId);
        if (actor.role !== 'gm' && !hasKey) return fail('LOCKED', 'Está trancado.');
        if (hasKey) lockable = { ...lockable, locked: false };
      }
      const updated: Entity = {
        ...target,
        components: { ...target.components, openable: { ...openable, isOpen: wantOpen }, ...(lockable ? { lockable } : {}) },
      };
      return { ok: true, state: withEntities(state, [updated]), changed: [updated.id], regionsChanged: [] };
    }

    case 'collect': {
      const item = findVisible(state, actor, cmd.itemId);
      if (!item) return fail('NOT_FOUND', 'Item não encontrado.');
      if (!item.components.collectible) return fail('INVALID', 'Este item não pode ser pego.');
      const character = findVisible(state, actor, cmd.characterId);
      if (!character || character.kind !== 'character') return fail('NOT_FOUND', 'Personagem não encontrado.');
      if (!canControl(character, actor)) return fail('FORBIDDEN', 'Você não controla este personagem.');
      if (!character.components.container?.slots.includes('inventory')) return fail('INVALID', 'Personagem sem inventário.');
      if (item.parentId === character.id) return fail('CONFLICT', 'Item já está no inventário.');
      if (item.parentId !== null) {
        const holder = state.entities[item.parentId];
        if (holder?.kind === 'character') return fail('CONFLICT', 'Item está com outro personagem.');
        if (holder && isContainerClosed(state, holder)) return fail('CONFLICT', 'O recipiente está fechado.');
      }
      const { regionId: _dropRegion, ...rest } = item;
      const moved: Entity = {
        ...rest,
        parentId: character.id,
        slot: 'inventory',
        floorId: character.floorId,
        transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: item.transform.scale },
      };
      return { ok: true, state: withEntities(state, [moved]), changed: [moved.id], regionsChanged: [] };
    }

    case 'move': {
      const target = findVisible(state, actor, cmd.entityId);
      if (!target) return fail('NOT_FOUND', 'Entidade não encontrada.');
      if (actor.role !== 'gm') {
        if (!target.components.movable || !canControl(target, actor)) return fail('FORBIDDEN', 'Você não pode mover isto.');
      }
      if (target.parentId !== null) return fail('INVALID', 'Mova o recipiente, não o conteúdo.');
      if (!cmd.position.every(Number.isFinite)) return fail('INVALID', 'Posição inválida.');
      const rotation: Vec3 = [...target.transform.rotation];
      if (cmd.rotationY !== undefined) {
        if (!Number.isFinite(cmd.rotationY)) return fail('INVALID', 'Rotação inválida.');
        rotation[1] = cmd.rotationY;
      }
      const moved: Entity = { ...target, transform: { ...target.transform, position: [...cmd.position], rotation } };
      return { ok: true, state: withEntities(state, [moved]), changed: [moved.id], regionsChanged: [] };
    }

    case 'setHidden': {
      const target = state.entities[cmd.entityId];
      if (!target) return fail('NOT_FOUND', 'Entidade não encontrada.');
      const updated: Entity = { ...target, gm: { ...target.gm, hidden: cmd.hidden } };
      return { ok: true, state: withEntities(state, [updated]), changed: [updated.id], regionsChanged: [] };
    }

    case 'setLocked': {
      const target = state.entities[cmd.entityId];
      if (!target?.components.lockable) return fail('NOT_FOUND', 'Fechadura não encontrada.');
      const updated: Entity = {
        ...target,
        components: { ...target.components, lockable: { ...target.components.lockable, locked: cmd.locked } },
      };
      return { ok: true, state: withEntities(state, [updated]), changed: [updated.id], regionsChanged: [] };
    }

    case 'setRegionRevealed': {
      const region = state.regions[cmd.regionId];
      if (!region) return fail('NOT_FOUND', 'Região não encontrada.');
      const revealedTo = cmd.revealedTo === 'all' ? 'all' : [...cmd.revealedTo];
      return {
        ok: true,
        state: { ...state, revision: state.revision + 1, regions: { ...state.regions, [region.id]: { ...region, revealedTo } } },
        changed: [],
        regionsChanged: [region.id],
      };
    }
  }
}
