import { cellKey, reachable } from './map-rules.js';
import { footprintOf, gridRulesFor, sizeOf } from './map-grid.js';
import type { Entity, EntityId, RegionId, UserId, Vec3, Viewer, WorldState } from './model.js';
import { isContainerClosed, isVisibleTo } from './projection.js';
import { regionAt, tokenEntity, type TokenKind } from './builders.js';
import { SIZES, type SizeCategory } from './map-rules.js';
import { stairsDestination, standError, walkError } from './movement.js';

export type WorldCommand =
  | { type: 'open'; entityId: EntityId; characterId?: EntityId }
  | { type: 'close'; entityId: EntityId }
  | { type: 'collect'; itemId: EntityId; characterId: EntityId }
  | { type: 'move'; entityId: EntityId; position: Vec3; rotationY?: number }
  | { type: 'useStairs'; characterId: EntityId; stairsId: EntityId }
  | { type: 'setHidden'; entityId: EntityId; hidden: boolean }
  | { type: 'setRegionRevealed'; regionId: RegionId; revealedTo: 'all' | UserId[] }
  | { type: 'setLocked'; entityId: EntityId; locked: boolean }
  /** Turns a switchable (lamp) on/off. Any viewer who can see it (VTT-037). */
  | { type: 'toggle'; entityId: EntityId; on: boolean }
  /** GM only: combat from the site (MAP-3). Changing round or turn resets the meters spent. */
  | { type: 'syncCombat'; active: boolean; round: number; turnRef: string | null; deslocamentoM: Record<string, number> }
  /** GM only, live (UI-1e): puts a character or creature token on the map. Creatures start hidden. */
  | {
      type: 'placeToken';
      entityId: EntityId;
      kind: TokenKind;
      floorId: string;
      position: Vec3;
      name: string;
      size?: SizeCategory;
      hidden?: boolean;
      externalCharacterRef?: { system: string; id: string };
      controlledBy?: UserId[];
    }
  /** GM only, live (UI-1e): takes a token off the map; what it carried is dropped where it stood. */
  | { type: 'removeToken'; entityId: EntityId };

export type CommandErrorCode = 'NOT_FOUND' | 'FORBIDDEN' | 'INVALID' | 'LOCKED' | 'CONFLICT';

export type CommandResult =
  | { ok: true; state: WorldState; changed: EntityId[]; regionsChanged: RegionId[] }
  | { ok: false; code: CommandErrorCode; message: string };

const GM_ONLY: ReadonlySet<WorldCommand['type']> = new Set(['setHidden', 'setRegionRevealed', 'setLocked', 'syncCombat', 'placeToken', 'removeToken']);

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

/** Moves a root (and its subtree's floor) to a new spot; the root takes the room region under it. */
function relocate(state: WorldState, target: Entity, floorId: string, position: Vec3, rotation: Vec3): Entity[] {
  const region = regionAt(state, floorId, [position[0], position[2]]);
  const { regionId: _old, ...rest } = target;
  const root: Entity = { ...rest, floorId, transform: { ...target.transform, position: [...position], rotation: [...rotation] } };
  if (region) root.regionId = region;
  else if (target.regionId && floorId === target.floorId) root.regionId = target.regionId; // off-slab: keep (safe default)
  const out = [root];
  if (floorId !== target.floorId) {
    const ids = [target.id];
    for (let i = 0; i < ids.length; i++)
      for (const e of Object.values(state.entities))
        if (e.parentId === ids[i]) {
          ids.push(e.id);
          out.push({ ...e, floorId });
        }
  }
  return out;
}

function carries(state: WorldState, characterId: EntityId, itemId: EntityId): boolean {
  const item = state.entities[itemId];
  return item?.parentId === characterId && item.slot === 'inventory';
}

/**
 * Validates and applies a command. Pure: returns a new state or an error, never mutates the input.
 * The server must serialize calls per scene; this function assumes exclusive access to `state`.
 */
const DEFAULT_DESLOCAMENTO_M = 9;

/** In combat, only the character whose turn it is may move (players). Characters without a sheet never have a turn. */
function notYourTurn(state: WorldState, e: Entity): boolean {
  const c = state.combat;
  if (!c?.active || e.kind !== 'character') return false;
  return !e.externalCharacterRef || e.externalCharacterRef.id !== c.turnRef;
}

/**
 * MAP-3: a player's move in combat costs the shortest path with the book's costs (diagonal and difficult terrain
 * double); at most 2× deslocamento per turn. Returns the new total spent, null outside combat, or an error text.
 */
function combatMoveCost(state: WorldState, actor: Viewer, target: Entity, to: Vec3): { spentM: number } | null | string {
  const c = state.combat;
  if (!c?.active || target.kind !== 'character') return null;
  if (notYourTurn(state, target)) return 'Não é a vez deste personagem.';
  const desloc = c.deslocamentoM[target.externalCharacterRef!.id] ?? DEFAULT_DESLOCAMENTO_M;
  const spent = c.spentM[target.id] ?? 0;
  const remaining = Math.max(0, desloc * 2 - spent);
  const start = footprintOf(state, target);
  const dest = footprintOf(state, { ...target, transform: { ...target.transform, position: [to[0], target.transform.position[1], to[2]] } });
  if (dest.cell[0] === start.cell[0] && dest.cell[1] === start.cell[1]) return { spentM: spent };
  const reach = reachable(start, remaining, gridRulesFor(state, actor, target.floorId, target), { id: target.id, size: sizeOf(target) });
  const r = reach.get(cellKey(dest.cell));
  if (!r) return `Movimento maior que o deslocamento restante neste turno (${remaining.toLocaleString('pt-BR')} m).`;
  return { spentM: spent + r.costM };
}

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
      // VTT-028: players walk on known floor along open straight paths; the GM may place freely.
      const from = [target.transform.position[0], target.transform.position[2]] as const;
      const to = [cmd.position[0], cmd.position[2]] as const;
      let combat = state.combat;
      if (actor.role !== 'gm') {
        const err = walkError(state, actor, target.floorId, from, to);
        if (err) return fail('INVALID', err);
        const budget = combatMoveCost(state, actor, target, cmd.position);
        if (typeof budget === 'string') return fail(budget.startsWith('Não é') ? 'FORBIDDEN' : 'INVALID', budget);
        if (budget && combat) combat = { ...combat, spentM: { ...combat.spentM, [target.id]: budget.spentM } };
      }
      const moved = relocate(state, target, target.floorId, [cmd.position[0], target.transform.position[1], cmd.position[2]], rotation);
      const next = withEntities(state, moved);
      return { ok: true, state: combat === state.combat ? next : { ...next, combat }, changed: moved.map((e) => e.id), regionsChanged: [] };
    }

    case 'useStairs': {
      const character = findVisible(state, actor, cmd.characterId);
      if (!character || character.kind !== 'character') return fail('NOT_FOUND', 'Personagem não encontrado.');
      if (!canControl(character, actor)) return fail('FORBIDDEN', 'Você não controla este personagem.');
      if (actor.role !== 'gm' && notYourTurn(state, character)) return fail('FORBIDDEN', 'Não é a vez deste personagem.');
      if (character.parentId !== null) return fail('INVALID', 'Personagem precisa estar no mapa.');
      const stairs = findVisible(state, actor, cmd.stairsId);
      if (!stairs) return fail('NOT_FOUND', 'Escada não encontrada.');
      const dest = stairsDestination(state, stairs, character.floorId, [character.transform.position[0], character.transform.position[2]]);
      if (typeof dest === 'string') return fail('INVALID', dest);
      const err = standError(state, actor, dest.floorId, dest.position);
      if (err) return fail('INVALID', 'Não dá para sair da escada ali.');
      const moved = relocate(state, character, dest.floorId, [dest.position[0], 0, dest.position[1]], character.transform.rotation);
      return { ok: true, state: withEntities(state, moved), changed: moved.map((e) => e.id), regionsChanged: [] };
    }

    case 'setHidden': {
      const target = state.entities[cmd.entityId];
      if (!target) return fail('NOT_FOUND', 'Entidade não encontrada.');
      const updated: Entity = { ...target, gm: { ...target.gm, hidden: cmd.hidden } };
      return { ok: true, state: withEntities(state, [updated]), changed: [updated.id], regionsChanged: [] };
    }

    case 'syncCombat': {
      const entries = Object.entries(cmd.deslocamentoM);
      if (!Number.isInteger(cmd.round) || cmd.round < 0 || cmd.round > 100000 || entries.length > 500) return fail('INVALID', 'Combate inválido.');
      if (entries.some(([k, v]) => k.length > 128 || !Number.isFinite(v) || v < 0 || v > 300)) return fail('INVALID', 'Deslocamento inválido.');
      const prev = state.combat;
      const sameTurn = !!prev && prev.active === cmd.active && prev.round === cmd.round && prev.turnRef === cmd.turnRef;
      const combat = { active: cmd.active, round: cmd.round, turnRef: cmd.turnRef, deslocamentoM: { ...cmd.deslocamentoM }, spentM: sameTurn ? prev.spentM : {} };
      return { ok: true, state: { ...state, revision: state.revision + 1, combat }, changed: [], regionsChanged: [] };
    }

    case 'toggle': {
      const target = findVisible(state, actor, cmd.entityId);
      if (!target) return fail('NOT_FOUND', 'Objeto não encontrado.');
      const sw = target.components.switchable;
      if (!sw) return fail('INVALID', 'Isto não liga nem desliga.');
      if (sw.on === cmd.on) return fail('CONFLICT', cmd.on ? 'Já está ligado.' : 'Já está desligado.');
      const next: Entity = { ...target, components: { ...target.components, switchable: { on: cmd.on } } };
      return { ok: true, state: withEntities(state, [next]), changed: [next.id], regionsChanged: [] };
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

    case 'placeToken': {
      if (state.entities[cmd.entityId]) return fail('CONFLICT', 'Já existe algo com este id.');
      if (!state.floors.some((f) => f.id === cmd.floorId)) return fail('NOT_FOUND', 'Andar não encontrado.');
      if (cmd.kind !== 'character' && cmd.kind !== 'creature') return fail('INVALID', 'Tipo inválido.');
      if (!cmd.position.every((v) => Number.isFinite(v) && Math.abs(v) <= 10_000)) return fail('INVALID', 'Posição inválida.');
      const name = cmd.name.trim();
      if (!name || name.length > 80) return fail('INVALID', 'Nome inválido.');
      if (cmd.size !== undefined && !Object.hasOwn(SIZES, cmd.size)) return fail('INVALID', 'Tamanho inválido.');
      if ((cmd.controlledBy?.length ?? 0) > 16) return fail('INVALID', 'Jogadores demais.');
      const token = tokenEntity(state, { ...cmd, id: cmd.entityId, name });
      return { ok: true, state: withEntities(state, [token]), changed: [token.id], regionsChanged: [] };
    }

    case 'removeToken': {
      const target = state.entities[cmd.entityId];
      if (!target) return fail('NOT_FOUND', 'Entidade não encontrada.');
      if (target.kind !== 'character' || target.parentId !== null || target.structure) return fail('INVALID', 'Só dá para remover personagens e criaturas.');
      const [x, , z] = target.transform.position;
      const region = regionAt(state, target.floorId, [x, z]);
      const entities = { ...state.entities };
      delete entities[target.id];
      const dropped: EntityId[] = [];
      // what it carried falls where it stood (never deleted with the token)
      for (const e of Object.values(state.entities)) {
        if (e.parentId !== target.id) continue;
        const { slot: _slot, regionId: _r, ...rest } = e;
        entities[e.id] = { ...rest, parentId: null, floorId: target.floorId, transform: { ...e.transform, position: [x, 0, z] }, ...(region ? { regionId: region } : {}) };
        dropped.push(e.id);
      }
      const combat = state.combat?.spentM[target.id] !== undefined ? { ...state.combat, spentM: Object.fromEntries(Object.entries(state.combat.spentM).filter(([k]) => k !== target.id)) } : state.combat;
      const next: WorldState = { ...state, revision: state.revision + 1, entities, ...(combat ? { combat } : {}) };
      return { ok: true, state: next, changed: [target.id, ...dropped], regionsChanged: [] };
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
