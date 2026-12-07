import { describe, expect, it } from 'vitest';
import { createSampleHouse, SAMPLE_USERS } from '@vtt/world-core';
import { SqliteWorldRepository } from './repository.js';
import { SceneRoom } from './room.js';

describe('SceneRoom keeps the live combat (MAP-3)', () => {
  it('an editor publish does not erase the combat synced from the site', () => {
    const repo = new SqliteWorldRepository(':memory:');
    const state = createSampleHouse();
    const members = [{ userId: SAMPLE_USERS.gm, name: 'Mestre', role: 'gm' as const }];
    repo.createScene({ sceneId: 's1', state, members });
    const room = new SceneRoom('s1', repo, { state, members });
    const conn = { send: () => undefined };
    room.join(conn as never, members[0]!);
    const r = room.handleCommand(conn as never, 'r1', { type: 'syncCombat', active: true, round: 3, turnRef: 'sheet-001', deslocamentoM: {} });
    expect(r).toMatchObject({ type: 'ack' });
    expect(room.publishState(SAMPLE_USERS.gm, createSampleHouse(), room.revision, false).ok).toBe(true);
    expect(room.fullState.combat?.round).toBe(3);
    // the dev reset (browser tests) starts without a combat
    expect(room.publishState(SAMPLE_USERS.gm, createSampleHouse(), room.revision, true, { resetCombat: true }).ok).toBe(true);
    expect(room.fullState.combat).toBeUndefined();
  });
});
