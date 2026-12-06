import { describe, expect, it } from 'vitest';
import { applyCommand, type WorldCommand } from './commands.js';
import { createSampleHouse, SAMPLE_USERS } from './fixtures/sample-house.js';
import type { Viewer, WorldState } from './model.js';
import { computeVisibleIds, projectWorld } from './projection.js';
import { validateWorld } from './validate.js';

const GM: Viewer = { userId: SAMPLE_USERS.gm, role: 'gm' };
const A: Viewer = { userId: SAMPLE_USERS.playerA, role: 'player' };
const B: Viewer = { userId: SAMPLE_USERS.playerB, role: 'player' };

function run(state: WorldState, actor: Viewer, cmd: WorldCommand): WorldState {
  const r = applyCommand(state, actor, cmd);
  if (!r.ok) throw new Error(`${cmd.type} failed: ${r.code} ${r.message}`);
  return r.state;
}

describe('sample house', () => {
  it('is structurally valid', () => {
    expect(validateWorld(createSampleHouse())).toEqual([]);
  });
});

describe('projection', () => {
  it('GM sees everything including gm data', () => {
    const s = createSampleHouse();
    const p = projectWorld(s, GM);
    expect(Object.keys(p.entities).length).toBe(Object.keys(s.entities).length);
    expect(p.entities['creature-1']?.gm?.notes).toContain('luz');
  });

  it('players never receive gm data, hidden entities or unrevealed regions', () => {
    const s = createSampleHouse();
    const json = JSON.stringify(projectWorld(s, B));
    for (const secret of ['creature-1', 'Sombra', 'Ataca se a luz', 'item-diary', 'Investigação', 'item-photo', 'counter', 'r-cozinha', 'Quarto trancado', '"gm"']) {
      expect(json.includes(secret), `leaked ${secret}`).toBe(false);
    }
  });

  it('keeps non-confidential structure of unrevealed regions, withholds it when confidential', () => {
    const s = createSampleHouse();
    expect(computeVisibleIds(s, B).has('slab-cozinha')).toBe(true);
    const confidential = { ...s, settings: { structureConfidential: true } };
    expect(computeVisibleIds(confidential, B).has('slab-cozinha')).toBe(false);
  });

  it('per-player region reveal', () => {
    const s = createSampleHouse();
    expect(computeVisibleIds(s, A).has('slab-corredor')).toBe(true);
    expect(projectWorld(s, A).regions['r-corredor']).toBeDefined();
    expect(projectWorld(s, B).regions['r-corredor']).toBeUndefined();
  });

  it('closed container contents are withheld; parts are visible', () => {
    const s = createSampleHouse();
    const ids = computeVisibleIds(s, A);
    expect(ids.has('cabinet-1-door')).toBe(true);
    expect(ids.has('cabinet-1-drawer')).toBe(true);
    expect(ids.has('item-key')).toBe(false);
    expect(ids.has('item-letter')).toBe(false);
  });

  it('opening the door reveals shelf items except GM-hidden ones', () => {
    const s = run(createSampleHouse(), A, { type: 'open', entityId: 'cabinet-1-door' });
    const ids = computeVisibleIds(s, B);
    expect(ids.has('item-key')).toBe(true);
    expect(ids.has('item-diary')).toBe(false);
  });
});

describe('commands', () => {
  it('locked drawer: player fails, key unlocks after collecting it', () => {
    let s = createSampleHouse();
    const locked = applyCommand(s, A, { type: 'open', entityId: 'cabinet-1-drawer', characterId: 'pc-a' });
    expect(locked).toMatchObject({ ok: false, code: 'LOCKED' });

    s = run(s, A, { type: 'open', entityId: 'cabinet-1-door' });
    s = run(s, A, { type: 'collect', itemId: 'item-key', characterId: 'pc-a' });
    s = run(s, A, { type: 'open', entityId: 'cabinet-1-drawer', characterId: 'pc-a' });
    expect(s.entities['cabinet-1-drawer']?.components.lockable?.locked).toBe(false);
    expect(computeVisibleIds(s, B).has('item-letter')).toBe(true);
  });

  it('inventory contents are private to the controller', () => {
    let s = run(createSampleHouse(), A, { type: 'open', entityId: 'cabinet-1-door' });
    s = run(s, A, { type: 'collect', itemId: 'item-key', characterId: 'pc-a' });
    expect(computeVisibleIds(s, A).has('item-key')).toBe(true);
    expect(computeVisibleIds(s, B).has('item-key')).toBe(false);
    expect(computeVisibleIds(s, GM).has('item-key')).toBe(true);
  });

  it('concurrent collect: second player cannot duplicate the item', () => {
    let s = run(createSampleHouse(), A, { type: 'open', entityId: 'cabinet-1-door' });
    s = run(s, A, { type: 'collect', itemId: 'item-key', characterId: 'pc-a' });
    const second = applyCommand(s, B, { type: 'collect', itemId: 'item-key', characterId: 'pc-b' });
    expect(second).toMatchObject({ ok: false, code: 'NOT_FOUND' });
    const holders = Object.values(s.entities).filter((e) => e.id === 'item-key');
    expect(holders).toHaveLength(1);
    expect(holders[0]?.parentId).toBe('pc-a');
  });

  it('cannot collect through a closed container or with another player character', () => {
    const s = createSampleHouse();
    expect(applyCommand(s, A, { type: 'collect', itemId: 'item-key', characterId: 'pc-a' })).toMatchObject({ ok: false, code: 'NOT_FOUND' });
    const opened = run(s, A, { type: 'open', entityId: 'cabinet-1-door' });
    expect(applyCommand(opened, A, { type: 'collect', itemId: 'item-key', characterId: 'pc-b' })).toMatchObject({ ok: false, code: 'FORBIDDEN' });
  });

  it('hidden targets are indistinguishable from missing ones', () => {
    const s = createSampleHouse();
    const hidden = applyCommand(s, A, { type: 'move', entityId: 'creature-1', position: [0, 0, 0] });
    const missing = applyCommand(s, A, { type: 'move', entityId: 'does-not-exist', position: [0, 0, 0] });
    expect(hidden).toEqual(missing);
  });

  it('players cannot run GM commands', () => {
    const s = createSampleHouse();
    for (const cmd of [
      { type: 'setHidden', entityId: 'pc-a', hidden: true },
      { type: 'setRegionRevealed', regionId: 'r-cozinha', revealedTo: 'all' },
      { type: 'setLocked', entityId: 'cabinet-1-drawer', locked: false },
    ] as WorldCommand[]) {
      expect(applyCommand(s, A, cmd)).toMatchObject({ ok: false, code: 'FORBIDDEN' });
    }
  });

  it('GM reveal and re-hide of a region', () => {
    let s = run(createSampleHouse(), GM, { type: 'setRegionRevealed', regionId: 'r-cozinha', revealedTo: 'all' });
    expect(computeVisibleIds(s, B).has('item-photo')).toBe(true);
    s = run(s, GM, { type: 'setRegionRevealed', regionId: 'r-cozinha', revealedTo: [] });
    expect(computeVisibleIds(s, B).has('item-photo')).toBe(false);
  });

  it('players move only their own movable characters; input is validated', () => {
    const s = createSampleHouse();
    expect(applyCommand(s, A, { type: 'move', entityId: 'pc-b', position: [0, 0, 0] })).toMatchObject({ ok: false, code: 'FORBIDDEN' });
    expect(applyCommand(s, A, { type: 'move', entityId: 'pc-a', position: [Number.NaN, 0, 0] })).toMatchObject({ ok: false, code: 'INVALID' });
    const moved = run(s, A, { type: 'move', entityId: 'pc-a', position: [-2, 0, -1] });
    expect(moved.entities['pc-a']?.transform.position).toEqual([-2, 0, -1]);
    expect(moved.revision).toBe(s.revision + 1);
  });

  it('commands never mutate the input state', () => {
    const s = createSampleHouse();
    const before = JSON.stringify(s);
    run(s, A, { type: 'open', entityId: 'cabinet-1-door' });
    run(s, GM, { type: 'setHidden', entityId: 'pc-a', hidden: true });
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe('lights (VTT-037)', () => {
  it('anyone who sees a lamp can toggle it; hidden lamps are not reachable or projected', () => {
    let s = createSampleHouse();
    s = run(s, B, { type: 'toggle', entityId: 'lamp-sala', on: false });
    expect(s.entities['lamp-sala']!.components.switchable!.on).toBe(false);
    expect(applyCommand(s, B, { type: 'toggle', entityId: 'lamp-sala', on: false })).toMatchObject({ ok: false, code: 'CONFLICT' });
    expect(applyCommand(s, B, { type: 'toggle', entityId: 'lamp-cozinha', on: false })).toMatchObject({ ok: false, code: 'NOT_FOUND' });
    expect(applyCommand(s, B, { type: 'toggle', entityId: 'table-sala', on: true })).toMatchObject({ ok: false, code: 'INVALID' });
    expect(projectWorld(s, B).entities['lamp-cozinha']).toBeUndefined();
    expect(projectWorld(s, GM).entities['lamp-cozinha']?.components.light).toBeDefined();
  });

  it('rejects malformed lights', () => {
    const s = createSampleHouse();
    s.entities['lamp-sala']!.components.light!.color = 'red';
    expect(validateWorld(s).map((i) => i.code)).toContain('BAD_LIGHT');
    const spot = createSampleHouse();
    spot.entities['lamp-sala']!.components.light = { ...spot.entities['lamp-sala']!.components.light!, kind: 'spot', angle: 30, pitch: 20, effect: 'flicker' };
    expect(validateWorld(spot)).toEqual([]);
    spot.entities['lamp-sala']!.components.light!.angle = 120;
    expect(validateWorld(spot).map((i) => i.code)).toContain('BAD_LIGHT');
  });
});
