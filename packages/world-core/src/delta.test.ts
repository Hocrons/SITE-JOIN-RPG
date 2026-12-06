import { describe, expect, it } from 'vitest';
import { applyCommand } from './commands.js';
import { applyDelta, diffProjections, isEmptyDelta } from './delta.js';
import { createSampleHouse, SAMPLE_USERS } from './fixtures/sample-house.js';
import type { Viewer, WorldState } from './model.js';
import { projectWorld } from './projection.js';

const GM: Viewer = { userId: SAMPLE_USERS.gm, role: 'gm' };
const B: Viewer = { userId: SAMPLE_USERS.playerB, role: 'player' };

function ok(state: WorldState, actor: Viewer, cmd: Parameters<typeof applyCommand>[2]): WorldState {
  const r = applyCommand(state, actor, cmd);
  if (!r.ok) throw new Error(r.message);
  return r.state;
}

describe('delta', () => {
  it('diff + apply reproduces the next projection (reveal then re-hide)', () => {
    const s0 = createSampleHouse();
    const s1 = ok(s0, GM, { type: 'setRegionRevealed', regionId: 'r-cozinha', revealedTo: 'all' });
    const s2 = ok(s1, GM, { type: 'setRegionRevealed', regionId: 'r-cozinha', revealedTo: [] });
    const p0 = projectWorld(s0, B);
    const p1 = projectWorld(s1, B);
    const p2 = projectWorld(s2, B);

    const d1 = diffProjections(p0, p1);
    expect(d1.upserts.map((e) => e.id)).toEqual(expect.arrayContaining(['item-photo', 'counter']));
    expect(applyDelta(p0, d1)).toEqual(p1);

    const d2 = diffProjections(p1, p2);
    expect(d2.removes).toEqual(expect.arrayContaining(['item-photo', 'counter']));
    expect(d2.regionRemoves).toEqual(['r-cozinha']);
    expect(applyDelta(p1, d2)).toEqual(p2);
  });

  it('changes invisible to a viewer produce an empty delta for that viewer', () => {
    const s0 = createSampleHouse();
    const s1 = ok(s0, GM, { type: 'setHidden', entityId: 'creature-1', hidden: false }); // still in hidden region
    expect(isEmptyDelta({ ...diffProjections(projectWorld(s0, B), projectWorld(s1, B)) })).toBe(true);
  });
});
