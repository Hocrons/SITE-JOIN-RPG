import { describe, expect, it } from 'vitest';
import { applyCommand, type CommandResult } from './commands.js';
import { createSampleHouse, SAMPLE_USERS } from './fixtures/sample-house.js';
import { projectWorld } from './projection.js';
import { applyDelta, diffProjections } from './delta.js';
import type { Viewer, WorldState } from './model.js';

const gm: Viewer = { userId: SAMPLE_USERS.gm, role: 'gm' };
const ana: Viewer = { userId: SAMPLE_USERS.playerA, role: 'player' };
const bruno: Viewer = { userId: SAMPLE_USERS.playerB, role: 'player' };
const ok = (r: CommandResult): WorldState => {
  if (!r.ok) throw new Error(r.message);
  return r.state;
};
const sync = (s: WorldState, turnRef: string | null, round = 1, active = true) =>
  ok(applyCommand(s, gm, { type: 'syncCombat', active, round, turnRef, deslocamentoM: { 'sheet-001': 1.5, 'sheet-002': 9 } }));
const move = (s: WorldState, who: Viewer, x: number, z: number) => applyCommand(s, who, { type: 'move', entityId: 'pc-a', position: [x, 0, z] });

describe('combat turn and movement budget (MAP-3)', () => {
  it('only the GM syncs combat', () => {
    const r = applyCommand(createSampleHouse(), ana, { type: 'syncCombat', active: true, round: 1, turnRef: 'sheet-001', deslocamentoM: {} });
    expect(r.ok).toBe(false);
  });

  it('a player moves only on its turn, at most 2× deslocamento, and the GM is free', () => {
    let s = sync(createSampleHouse(), 'sheet-002');
    const notTurn = move(s, ana, -0.75, 0.75);
    expect(notTurn.ok || notTurn.code).toBe('FORBIDDEN');
    expect(move(s, gm, -0.75, 0.75).ok).toBe(true);

    s = sync(s, 'sheet-001');
    s = ok(move(s, ana, -0.75, 0.75)); // 1 square east: 1.5 m
    expect(s.combat!.spentM['pc-a']).toBeCloseTo(1.5);
    s = ok(move(s, ana, -2.25, 0.75)); // back: 3 m spent = 2 × 1.5
    const over = move(s, ana, -0.75, 0.75);
    expect(over.ok || over.message).toMatch(/deslocamento restante/);

    s = sync(s, 'sheet-001'); // same turn: budget kept
    expect(s.combat!.spentM['pc-a']).toBeCloseTo(3);
    s = sync(sync(s, 'sheet-002'), 'sheet-001', 2); // next round: reset
    expect(s.combat!.spentM['pc-a'] ?? 0).toBe(0);
    s = sync(s, null, 2, false); // combat ended: free walking
    expect(move(s, ana, -0.75, 0.75).ok).toBe(true);
  });

  it('players see whose turn it is, but only their own budget; deltas carry combat', () => {
    const before = createSampleHouse();
    const s = sync(before, 'sheet-001');
    const pb = projectWorld(s, bruno).combat!;
    expect(pb.turnRef).toBe('sheet-001');
    expect(Object.keys(pb.deslocamentoM)).toEqual(['sheet-002']);
    const p0 = projectWorld(before, ana);
    const p1 = projectWorld(s, ana);
    expect(applyDelta(p0, diffProjections(p0, p1)).combat).toEqual(p1.combat);
  });
});
