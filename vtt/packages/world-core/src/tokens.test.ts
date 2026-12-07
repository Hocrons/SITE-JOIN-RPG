import { describe, expect, it } from 'vitest';
import { applyCommand, type WorldCommand } from './commands.js';
import { createSampleHouse, SAMPLE_USERS } from './fixtures/sample-house.js';
import type { Viewer, WorldState } from './model.js';
import { projectWorld } from './projection.js';
import { validateWorld } from './validate.js';

const GM: Viewer = { userId: SAMPLE_USERS.gm, role: 'gm' };
const A: Viewer = { userId: SAMPLE_USERS.playerA, role: 'player' };

const place = (over: Partial<Extract<WorldCommand, { type: 'placeToken' }>> = {}): WorldCommand => ({
  type: 'placeToken',
  entityId: 'tok-1',
  kind: 'character',
  floorId: 'floor-0',
  position: [-3, 0, 2],
  name: 'Agente novo',
  ...over,
});

function ok(state: WorldState, actor: Viewer, cmd: WorldCommand): WorldState {
  const r = applyCommand(state, actor, cmd);
  if (!r.ok) throw new Error(`${r.code}: ${r.message}`);
  return r.state;
}

describe('live tokens (placeToken / removeToken, UI-1e)', () => {
  it('only the GM may place or remove tokens', () => {
    const s = createSampleHouse();
    for (const cmd of [place(), { type: 'removeToken', entityId: 'pc-a' } as WorldCommand]) {
      const r = applyCommand(s, A, cmd);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.code).toBe('FORBIDDEN');
    }
  });

  it('a placed character stands in the room under it, valid, visible to players in a revealed room', () => {
    const s = ok(createSampleHouse(), GM, place({ controlledBy: [SAMPLE_USERS.playerA], externalCharacterRef: { system: 'paratus', id: 'p1' } }));
    const tok = s.entities['tok-1']!;
    expect(tok.regionId).toBe('r-sala');
    expect(tok.gm?.hidden).toBe(false);
    expect(tok.controlledBy).toEqual([SAMPLE_USERS.playerA]);
    expect(tok.transform.position).toEqual([-3, 0, 2]);
    expect(validateWorld(s)).toEqual([]);
    expect(projectWorld(s, A).entities['tok-1']).toBeDefined();
  });

  it('a creature starts hidden: never in the player projection until revealed', () => {
    let s = ok(createSampleHouse(), GM, place({ entityId: 'beast', kind: 'creature', name: 'Criatura', size: 'grande' }));
    expect(s.entities.beast!.gm?.hidden).toBe(true);
    expect(s.entities.beast!.components.creature?.size).toBe('grande');
    expect(projectWorld(s, A).entities.beast).toBeUndefined();
    expect(projectWorld(s, GM).entities.beast).toBeDefined();
    s = ok(s, GM, { type: 'setHidden', entityId: 'beast', hidden: false });
    expect(projectWorld(s, A).entities.beast).toBeDefined();
  });

  it('rejects bad input: taken id, unknown floor, bad name/size/position', () => {
    const s = createSampleHouse();
    const bad: WorldCommand[] = [
      place({ entityId: 'pc-a' }),
      place({ floorId: 'nope' }),
      place({ name: '   ' }),
      place({ name: 'x'.repeat(81) }),
      place({ size: 'gigante' as never }),
      place({ position: [Number.NaN, 0, 0] }),
      place({ position: [1e9, 0, 0] }),
    ];
    for (const cmd of bad) expect(applyCommand(s, GM, cmd).ok, JSON.stringify(cmd)).toBe(false);
  });

  it('removes characters only; what they carried drops where they stood', () => {
    const house = createSampleHouse();
    const letter = house.entities['item-letter']!;
    const s0: WorldState = { ...house, entities: { ...house.entities, [letter.id]: { ...letter, parentId: 'pc-a', slot: 'inventory' } } };
    const carried = Object.values(s0.entities).filter((e) => e.parentId === 'pc-a');
    expect(carried.length).toBeGreaterThan(0);
    const s = ok(s0, GM, { type: 'removeToken', entityId: 'pc-a' });
    expect(s.entities['pc-a']).toBeUndefined();
    for (const item of carried) {
      expect(s.entities[item.id]?.parentId).toBeNull();
      expect(s.entities[item.id]?.slot).toBeUndefined();
    }
    expect(validateWorld(s)).toEqual([]);
    expect(projectWorld(s, A).entities['pc-a']).toBeUndefined();
    for (const id of ['table-sala', 'slab-sala', 'nope']) expect(applyCommand(s0, GM, { type: 'removeToken', entityId: id }).ok).toBe(false);
  });
});
