import { createSampleHouse, projectWorld, SAMPLE_USERS } from '@vtt/world-core';
import { describe, expect, it } from 'vitest';
import { filterTokens, newTokenId, tablePlayers, tableTokens } from './table-tokens';

const gmWorld = () => projectWorld(createSampleHouse(), { userId: SAMPLE_USERS.gm, role: 'gm' });

describe('"Na mesa" list (UI-1e)', () => {
  it('lists the characters on the map by group, the hidden creature only for the GM', () => {
    const tokens = tableTokens(gmWorld());
    expect(tokens.map((x) => [x.id, x.group, x.hidden])).toEqual(
      expect.arrayContaining([
        ['pc-a', 'pc', false],
        ['creature-1', 'creature', true],
      ]),
    );
    expect(filterTokens(tokens, 'hidden').map((x) => x.id)).toEqual(['creature-1']);
    expect(filterTokens(tokens, 'pc').every((x) => x.group === 'pc')).toBe(true);
    const player = projectWorld(createSampleHouse(), { userId: SAMPLE_USERS.playerA, role: 'player' });
    expect(tableTokens(player).some((x) => x.id === 'creature-1')).toBe(false);
  });

  it('players to reveal to: token controllers and people online, never the GM', () => {
    const players = tablePlayers(gmWorld(), [
      { userId: SAMPLE_USERS.gm, name: 'Mestre' },
      { userId: SAMPLE_USERS.playerB, name: 'Bruno' },
    ]);
    expect(players.find((p) => p.userId === SAMPLE_USERS.playerA)?.name).toBeTruthy();
    expect(players.find((p) => p.userId === SAMPLE_USERS.playerB)?.name).toBe('Bruno');
    expect(players.some((p) => p.userId === SAMPLE_USERS.gm)).toBe(false);
  });

  it('new token ids are VTT-owned and match the protocol id pattern', () => {
    expect(newTokenId('creature', () => 'ab12')).toBe('criatura-ab12');
    expect(newTokenId('character')).toMatch(/^personagem-[A-Za-z0-9-]{8}$/);
  });
});
