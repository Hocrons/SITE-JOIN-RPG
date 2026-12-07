import { describe, expect, it } from 'vitest';
import { createSampleHouse, SAMPLE_USERS } from '@vtt/world-core';
import { SqliteWorldRepository } from './repository.js';
import { SceneRoom } from './room.js';

/** UI-1e: the GM's live token commands go through the room's authorization and per-viewer projection. */
describe('SceneRoom live tokens', () => {
  const setup = () => {
    const repo = new SqliteWorldRepository(':memory:');
    const state = createSampleHouse();
    const members = [
      { userId: SAMPLE_USERS.gm, name: 'Mestre', role: 'gm' as const },
      { userId: SAMPLE_USERS.playerA, name: 'Ana', role: 'player' as const },
    ];
    repo.createScene({ sceneId: 's1', state, members });
    const room = new SceneRoom('s1', repo, { state, members });
    const sent = { gm: [] as unknown[], a: [] as unknown[] };
    const gm = { send: (m: unknown) => sent.gm.push(m) };
    const a = { send: (m: unknown) => sent.a.push(m) };
    room.join(gm as never, members[0]!);
    room.join(a as never, members[1]!);
    sent.gm.length = 0;
    sent.a.length = 0;
    return { room, gm, a, sent, repo };
  };
  const json = (msgs: unknown) => JSON.stringify(msgs);

  it('a player cannot place or remove tokens', () => {
    const { room, a } = setup();
    const before = room.revision;
    expect(room.handleCommand(a as never, 'r1', { type: 'placeToken', entityId: 'x1', kind: 'character', floorId: 'floor-0', position: [-3, 0, 2], name: 'Intruso' })).toMatchObject({ type: 'error', code: 'FORBIDDEN' });
    expect(room.handleCommand(a as never, 'r2', { type: 'removeToken', entityId: 'pc-b' })).toMatchObject({ type: 'error', code: 'FORBIDDEN' });
    expect(room.revision).toBe(before);
    expect(room.fullState.entities['pc-b']).toBeDefined();
  });

  it('a hidden creature placed by the GM never reaches the player; revealing it does', () => {
    const { room, gm, sent, repo } = setup();
    const r = room.handleCommand(gm as never, 'r1', { type: 'placeToken', entityId: 'beast-1', kind: 'creature', floorId: 'floor-0', position: [-3, 0, 2], name: 'Coisa no escuro' });
    expect(r).toMatchObject({ type: 'ack' });
    expect(json(sent.gm)).toContain('beast-1');
    expect(json(sent.a)).not.toContain('beast-1');
    expect(json(sent.a)).not.toContain('Coisa no escuro');
    expect(repo.loadScene('s1')?.state.entities['beast-1']).toBeDefined(); // persisted
    room.handleCommand(gm as never, 'r2', { type: 'setHidden', entityId: 'beast-1', hidden: false });
    expect(json(sent.a)).toContain('Coisa no escuro');
    room.handleCommand(gm as never, 'r3', { type: 'removeToken', entityId: 'beast-1' });
    expect(json(sent.a.at(-1))).toContain('"removes":["beast-1"]');
  });
});
