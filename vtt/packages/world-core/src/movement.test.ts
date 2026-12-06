import { describe, expect, it } from 'vitest';
import { applyCommand, type WorldCommand } from './commands.js';
import { createSampleHouse, SAMPLE_USERS } from './fixtures/sample-house.js';
import type { Viewer, WorldState } from './model.js';
import { projectWorld } from './projection.js';
import { validateWorld } from './validate.js';

const GM: Viewer = { userId: SAMPLE_USERS.gm, role: 'gm' };
const A: Viewer = { userId: SAMPLE_USERS.playerA, role: 'player' };
const B: Viewer = { userId: SAMPLE_USERS.playerB, role: 'player' };

function run(state: WorldState, actor: Viewer, cmd: WorldCommand): WorldState {
  const r = applyCommand(state, actor, cmd);
  if (!r.ok) throw new Error(`${cmd.type}: ${r.message}`);
  expect(validateWorld(r.state)).toEqual([]);
  return r.state;
}
const move = (id: string, x: number, z: number): WorldCommand => ({ type: 'move', entityId: id, position: [x, 0, z] });

describe('movement rules (VTT-028)', () => {
  it('walks through doorways, not through walls or off the known floor', () => {
    let s = createSampleHouse(); // pc-a at (-3, 1.2) in the living room
    expect(applyCommand(s, A, move('pc-a', 2, -3))).toMatchObject({ ok: false, code: 'INVALID', message: expect.stringContaining('parede') });
    expect(applyCommand(s, A, move('pc-a', -6, 0))).toMatchObject({ ok: false, code: 'INVALID' });
    expect(applyCommand(s, A, move('pc-a', -4.95, 0))).toMatchObject({ ok: false, message: expect.stringContaining('espaço') });
    s = run(s, A, move('pc-a', -0.5, -2));
    s = run(s, A, move('pc-a', 2, -2)); // through the office doorway
    expect(s.entities['pc-a']!.regionId).toBe('r-escritorio');
    // GM places freely (through walls)
    expect(applyCommand(s, GM, move('pc-b', 2, -3)).ok).toBe(true);
  });

  it('entering a hidden room hides the character from others, not from its controller', () => {
    let s = createSampleHouse();
    s = run(s, A, move('pc-a', -0.5, 2));
    s = run(s, A, move('pc-a', 2, 2)); // kitchen doorway
    expect(s.entities['pc-a']!.regionId).toBe('r-cozinha');
    expect(projectWorld(s, B).entities['pc-a']).toBeUndefined();
    expect(projectWorld(s, A).entities['pc-a']).toBeDefined();
    // with a confidential layout, unrevealed floor is not "known": no probing by moving
    const conf = { ...createSampleHouse(), settings: { structureConfidential: true } };
    const r = applyCommand(run(conf, A, move('pc-a', -0.5, 2)), A, move('pc-a', 2, 2));
    expect(r).toMatchObject({ ok: false, message: 'Não há piso conhecido nesse ponto.' });
  });

  it('uses stairs up and down; inventory follows; needs reach and a visible landing', () => {
    let s = createSampleHouse();
    const up: WorldCommand = { type: 'useStairs', characterId: 'pc-a', stairsId: 'stairs' };
    expect(applyCommand(s, A, up)).toMatchObject({ ok: false, message: expect.stringContaining('perto') });
    s = run(s, A, move('pc-a', -4, 0));
    s = run(s, A, up);
    const pc = s.entities['pc-a']!;
    expect(pc.floorId).toBe('floor-1');
    expect(pc.regionId).toBe('r-corredor');
    expect(pc.transform.position[0]).toBeCloseTo(-4.4);
    expect(pc.transform.position[2]).toBeCloseTo(-3.6);
    for (const e of Object.values(s.entities)) if (e.parentId === 'pc-a') expect(e.floorId).toBe('floor-1');
    s = run(s, A, up); // from the top: goes down to just before the foot
    expect(s.entities['pc-a']!.floorId).toBe('floor-0');
    expect(s.entities['pc-a']!.transform.position[2]).toBeCloseTo(-0.1);
    // B cannot see the upper corridor when the layout is confidential
    const conf = { ...createSampleHouse(), settings: { structureConfidential: true } };
    const b1 = run(conf, B, move('pc-b', -4, 0));
    expect(applyCommand(b1, B, { type: 'useStairs', characterId: 'pc-b', stairsId: 'stairs' })).toMatchObject({ ok: false, code: 'INVALID' });
    expect(applyCommand(s, B, up)).toMatchObject({ ok: false, code: 'FORBIDDEN' });
    expect(applyCommand(s, A, { type: 'useStairs', characterId: 'pc-a', stairsId: 'slab-sala' })).toMatchObject({ ok: false, code: 'INVALID' });
  });
});
