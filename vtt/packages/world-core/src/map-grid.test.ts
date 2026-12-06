import { describe, expect, it } from 'vitest';
import { createSampleHouse, SAMPLE_USERS } from './fixtures/sample-house.js';
import { cellKey, reachable, cellOf } from './map-rules.js';
import { footprintOf, gridRulesFor, lightAt } from './map-grid.js';

const player = { userId: SAMPLE_USERS.playerA, role: 'player' as const };
const gm = { userId: SAMPLE_USERS.gm, role: 'gm' as const };

describe('map grid from the world', () => {
  it('reachable squares stay on known floor and respect walls; difficult terrain slows', () => {
    const s = createSampleHouse();
    const ana = s.entities['pc-a']!;
    const start = footprintOf(s, ana);
    expect(start).toMatchObject({ squares: 1, cell: cellOf(-3, 1.2) });
    const rules = gridRulesFor(s, player, ana.floorId, ana);
    const r = reachable(start, 9, rules, { id: ana.id, size: 'medio' });
    expect(r.size).toBeGreaterThan(5);
    for (const k of r.keys()) {
      const [x, z] = k.split(':').map(Number) as [number, number];
      expect(rules.standable([x, z])).toBe(true);
    }
    // mark everything difficult: fewer squares
    s.entities['mud'] = { ...ana, id: 'mud', kind: 'prop', name: 'Lama', controlledBy: undefined, externalCharacterRef: undefined,
      visual: { kind: 'procedural', shape: 'box', size: [40, 0.05, 40], color: '#000' }, components: { terrain: { difficult: true } } };
    const slow = reachable(start, 9, gridRulesFor(s, player, ana.floorId, ana), { id: ana.id, size: 'medio' });
    expect(slow.size).toBeLessThan(r.size);
  });

  it('hidden creatures do not occupy squares for players, but do for the GM', () => {
    const s = createSampleHouse();
    const forPlayer = gridRulesFor(s, player, 'floor-1');
    const forGm = gridRulesFor(s, gm, 'floor-1');
    expect(forPlayer.occupants!.some((o) => o.id === 'creature-1')).toBe(false);
    expect(forGm.occupants!.some((o) => o.id === 'creature-1')).toBe(true);
    expect(forGm.occupants!.find((o) => o.id === 'creature-1')!.footprint.cell).toEqual(cellOf(2.2, 1.5));
    expect(cellKey([0, 0])).toBe('0:0');
  });

  it('light level follows the scene preset', () => {
    const s = createSampleHouse();
    s.settings.lighting = 'night';
    expect(['claro', 'penumbra', 'escuro']).toContain(lightAt(s, gm, s.entities['pc-a']!));
    s.settings.lighting = 'outdoor';
    expect(lightAt(s, gm, s.entities['pc-a']!)).toBe('claro');
  });
});
