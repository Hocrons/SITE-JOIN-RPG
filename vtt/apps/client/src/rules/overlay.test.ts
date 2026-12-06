import { describe, expect, it } from 'vitest';
import { createSampleHouse, projectWorld, SAMPLE_USERS } from '@vtt/world-core';
import { movementOverlay, rangeOverlay, rulerText, sheetOf, targetReport } from './overlay';
import { parseSheets } from '../session/paratus-sheets';

const player = { userId: SAMPLE_USERS.playerA, role: 'player' as const };

describe('map rule overlays (client)', () => {
  const world = projectWorld(createSampleHouse(), player);
  const ana = world.entities['pc-a']!;

  it('movement: band 1 within deslocamento, band 2 up to double', () => {
    const cells = movementOverlay(world, player, ana, 9);
    expect(cells.some((c) => c.band === 1)).toBe(true);
    expect(cells.some((c) => c.band === 2)).toBe(true);
    expect(movementOverlay(world, player, ana, 1.5).length).toBeLessThan(cells.length);
  });

  it('range rings: ranged has range and double; melee only reach', () => {
    expect(rangeOverlay(world, ana, { alcanceM: 9, corpoACorpo: false }).map((r) => r.kind)).toEqual(['range', 'double']);
    const melee = rangeOverlay(world, ana, { alcanceM: 1.5, corpoACorpo: true });
    expect(melee).toHaveLength(1);
    const [x0, , x1] = melee[0]!.rect;
    expect(x1 - x0).toBeCloseTo(4.5); // 1 square around a 1-square footprint
  });

  it('ruler counts like the 2D board', () => {
    expect(rulerText([0.2, 0.2], [4.6, 1.0])).toBe('3 quadrados · 4,5 m');
  });

  it('target report between the two agents', () => {
    const bruno = world.entities['pc-b']!;
    const r = targetReport(world, player, ana, bruno, { nome: 'Pistola', alcanceM: 9, corpoACorpo: false }, {});
    expect(r.allowed).toBe(true);
    expect(r.lines[0]).toMatch(/Distância/);
  });

  it('sheets are sanitized and linked by external reference', () => {
    const sheets = parseSheets({ type: 'paratus-vtt-sheets', fichas: { p1: { nome: 'Diego', deslocamentoM: 9, ataques: [{ nome: 'Faca', alcanceM: 1.5, corpoACorpo: true }], condicoes: ['Caído', 3] }, ['x'.repeat(80)]: {} } })!;
    expect(Object.keys(sheets)).toEqual(['p1']);
    expect(sheets.p1!.condicoes).toEqual(['Caído']);
    expect(parseSheets({ type: 'other' })).toBeNull();
    expect(sheetOf({ ...ana, externalCharacterRef: { system: 'paratus', id: 'p1' } }, sheets)?.nome).toBe('Diego');
  });
});

describe('combat from the site (MAP-3)', () => {
  it('parses the site message, builds the GM command and detects sync', async () => {
    const { parseCombat, combatCommand } = await import('../session/paratus-sheets');
    const { combatInSync } = await import('./combat-sync');
    const c = parseCombat({ type: 'paratus-vtt-combat', combate: { ativo: true, rodada: 2, vez: 'p1' } })!;
    expect(c).toEqual({ ativo: true, rodada: 2, vez: 'p1' });
    expect(parseCombat({ type: 'paratus-vtt-combat', combate: { ativo: 'yes', rodada: -1, vez: 7 } })).toEqual({ ativo: false, rodada: 0, vez: null });
    const cmd = combatCommand(c, { p1: { nome: 'A', tipo: 'pj', deslocamentoM: 7.5, ataques: [], condicoes: [] } } as never);
    expect(cmd).toEqual({ type: 'syncCombat', active: true, round: 2, turnRef: 'p1', deslocamentoM: { p1: 7.5 } });
    const world = projectWorld(createSampleHouse(), player);
    expect(combatInSync(world, cmd)).toBe(false);
    expect(combatInSync({ ...world, combat: { active: true, round: 2, turnRef: 'p1', deslocamentoM: { p1: 7.5 }, spentM: {} } }, cmd)).toBe(true);
  });
});
