import { describe, expect, it } from 'vitest';
import {
  attackSummary,
  camouflageFromLight,
  canCrossOccupant,
  cellKey,
  chargeLimitM,
  climbOrSwimM,
  coverBetween,
  fallDice,
  gridBlocker,
  isElevated,
  isFlanking,
  jumpDT,
  lightLevelAt,
  metersBetween,
  pathTo,
  rangeCheck,
  rangeMeters,
  reachable,
  runDistanceM,
  segmentCrossesSquare,
  squaresBetween,
  stepCostM,
  straightMoveError,
  type Cell,
  type GridRules,
} from './map-rules.js';

const open10: GridRules = {
  standable: (c) => c[0] >= 0 && c[1] >= 0 && c[0] < 20 && c[1] < 20,
  open: () => true,
  difficult: () => false,
};
const at = (x: number, z: number, squares = 1, elevation = 0) => ({ cell: [x, z] as Cell, squares, elevation });

describe('distance and range (2D ruler: diagonal counts 1)', () => {
  it('counts squares between footprints like the 2D board', () => {
    expect(squaresBetween(at(0, 0), at(3, 5))).toBe(5);
    expect(squaresBetween(at(0, 0), at(1, 1))).toBe(1);
    expect(metersBetween(at(0, 0), at(6, 0))).toBe(9);
    // Grande (2×2) adjacent to a medium creature
    expect(squaresBetween(at(0, 0, 2), at(2, 1))).toBe(1);
    // vertical difference counts (3 m above = 2 squares)
    expect(squaresBetween(at(0, 0, 1, 3), at(1, 0))).toBe(2);
  });

  it('reads range text from the book', () => {
    expect(rangeMeters('Curto', false)).toBe(9);
    expect(rangeMeters('Médio', false)).toBe(18);
    expect(rangeMeters('longo', false)).toBe(36);
    expect(rangeMeters('Extremo', false)).toBe(90);
    expect(rangeMeters('', true)).toBe(1.5);
    expect(rangeMeters('12m', false)).toBe(12);
    expect(rangeMeters('Pessoal', false)).toBeNull();
  });

  it('allows double range at −5, thrown weapons only short at −5, melee within reach', () => {
    expect(rangeCheck(9, { kind: 'ranged', rangeM: 9 })).toEqual({ ok: true, penalty: 0 });
    expect(rangeCheck(18, { kind: 'ranged', rangeM: 9 })).toMatchObject({ ok: true, penalty: -5 });
    expect(rangeCheck(19.5, { kind: 'ranged', rangeM: 9 }).ok).toBe(false);
    expect(rangeCheck(9, { kind: 'thrown' })).toMatchObject({ ok: true, penalty: -5 });
    expect(rangeCheck(10.5, { kind: 'thrown' }).ok).toBe(false);
    expect(rangeCheck(1.5, { kind: 'melee', reachM: 1.5 }).ok).toBe(true);
    expect(rangeCheck(3, { kind: 'melee', reachM: 1.5 }).ok).toBe(false);
    expect(rangeCheck(3, { kind: 'melee', reachM: 3 }).ok).toBe(true);
  });
});

describe('movement costs (book)', () => {
  it('diagonal and difficult terrain cost double; flying up ×2, down ×½', () => {
    expect(stepCostM({ diagonal: false, difficult: false })).toBe(1.5);
    expect(stepCostM({ diagonal: true, difficult: false })).toBe(3);
    expect(stepCostM({ diagonal: false, difficult: true })).toBe(3);
    expect(stepCostM({ diagonal: true, difficult: true })).toBe(6);
    expect(stepCostM({ diagonal: false, difficult: false, vertical: 'up' })).toBe(3);
    expect(stepCostM({ diagonal: true, difficult: false, vertical: 'up' })).toBe(4.5);
    expect(stepCostM({ diagonal: false, difficult: false, vertical: 'down' })).toBe(0.75);
    expect(stepCostM({ diagonal: true, difficult: false, vertical: 'down' })).toBe(1.5);
  });

  it('9 m reaches 6 squares straight and 3 diagonally', () => {
    const r = reachable(at(5, 5), 9, open10, { size: 'medio' });
    expect(r.get(cellKey([11, 5]))?.costM).toBe(9);
    expect(r.has(cellKey([12, 5]))).toBe(false);
    expect(r.get(cellKey([8, 8]))?.costM).toBe(9);
    expect(r.has(cellKey([9, 9]))).toBe(false);
  });

  it('difficult terrain halves movement', () => {
    const rules = { ...open10, difficult: (c: Cell) => c[0] > 5 };
    const r = reachable(at(5, 5), 9, rules, { size: 'medio' });
    expect(r.has(cellKey([8, 5]))).toBe(true);
    expect(r.has(cellKey([9, 5]))).toBe(false);
  });

  it('walks around walls and does not cut corners', () => {
    const wall = new Set(['6:4', '6:5', '6:6']);
    const rules = { ...open10, standable: (c: Cell) => open10.standable(c) && !wall.has(cellKey(c)) };
    const r = reachable(at(5, 5), 9, rules, { size: 'medio' });
    // straight across costs more than going through the wall; (7,5) is 4.5 m without wall, longer with it
    const path = pathTo(r, [7, 5])!;
    expect(path[0]).toEqual([5, 5]);
    expect(path.some((c) => wall.has(cellKey(c)))).toBe(false);
    expect(r.get(cellKey([7, 5]))!.costM).toBeGreaterThan(3);
    // diagonal from (5,4) to (6,3) is fine, but (5,6)->(6,7) must not slip between (6,6) and (5,7) when (6,6) is wall
    expect(r.get(cellKey([6, 7]))!.costM).toBe(4.5);
  });

  it('crosses allies but not standing enemies, never ends on someone', () => {
    const line: GridRules = { ...open10, standable: (c) => c[1] === 0 && c[0] >= 0 && c[0] < 10 };
    const ally = { id: 'a', footprint: at(2, 0), ally: true, size: 'medio' as const };
    const enemy = { id: 'e', footprint: at(2, 0), ally: false, size: 'medio' as const };
    const withAlly = reachable(at(0, 0), 9, { ...line, occupants: [ally] }, { size: 'medio' });
    expect(withAlly.has('3:0')).toBe(true);
    expect(withAlly.has('2:0')).toBe(false);
    const withEnemy = reachable(at(0, 0), 9, { ...line, occupants: [enemy] }, { size: 'medio' });
    expect(withEnemy.has('3:0')).toBe(false);
    expect(canCrossOccupant('medio', { ...enemy, helpless: true })).toBe(true);
    expect(canCrossOccupant('medio', { ...enemy, size: 'colossal' })).toBe(true);
    expect(canCrossOccupant('medio', { ...enemy, size: 'enorme' })).toBe(false);
    expect(canCrossOccupant('minusculo', { ...enemy, size: 'grande', prone: true })).toBe(false);
    expect(canCrossOccupant('minusculo', { ...enemy, size: 'enorme', prone: true })).toBe(true);
  });

  it('large creatures need the whole footprint free', () => {
    const gap = new Set(['5:1']);
    const rules = { ...open10, standable: (c: Cell) => open10.standable(c) && !gap.has(cellKey(c)) };
    const r = reachable(at(3, 0, 2), 6, rules, { size: 'grande' });
    expect(r.has('4:0')).toBe(false); // would cover 5:1
    expect(r.has('2:0')).toBe(true);
  });

  it('investida, corrida, escalar, saltar and queda', () => {
    expect(chargeLimitM(9)).toBe(18);
    expect(chargeLimitM(1.5)).toBe(3);
    expect(runDistanceM(9, 15)).toBe(31.5); // 21 squares, book example
    expect(climbOrSwimM(9)).toBe(4.5);
    expect(climbOrSwimM(7.5)).toBe(3);
    expect(climbOrSwimM(9, true)).toBe(9);
    expect(jumpDT('longo', 3, 6)).toBe(10);
    expect(jumpDT('altura', 3, 6)).toBe(30);
    expect(jumpDT('longo', 6, 2)).toBe(25);
    expect(fallDice(9)).toBe(6);
    expect(fallDice(100)).toBe(40);
    expect(fallDice(9, true)).toBe(2);
    const rules = { ...open10, difficult: (c: Cell) => c[0] === 8 };
    expect(straightMoveError([0, 0], [6, 0], 18, open10)).toBeUndefined();
    expect(straightMoveError([5, 0], [10, 0], 18, rules)).toMatch(/terreno difícil/);
    expect(straightMoveError([0, 0], [13, 0], 18, open10)).toMatch(/Distância/);
  });
});

describe('cover, flanking, elevation, camouflage', () => {
  it('segment touching an edge or corner does not cross', () => {
    expect(segmentCrossesSquare([0, 0], [3, 3], [1, 1])).toBe(true);
    expect(segmentCrossesSquare([0, 1.5], [3, 1.5], [0, 1])).toBe(false); // along the edge
    expect(segmentCrossesSquare([0, 3], [3, 0], [1, 1])).toBe(false); // touches the corner only
  });

  it('wall between gives cover; fully behind a wall is total; open is none', () => {
    expect(coverBetween(at(0, 0), at(4, 0), gridBlocker([]))).toBe('nenhuma');
    expect(coverBetween(at(0, 0), at(4, 0), gridBlocker([[2, 0]]))).toBe('cobertura');
    const wall: Cell[] = [[2, -2], [2, -1], [2, 0], [2, 1], [2, 2]];
    expect(coverBetween(at(0, 0), at(4, 0), gridBlocker(wall))).toBe('total');
    // a creature in between gives cover too
    expect(coverBetween(at(0, 0), at(4, 0), gridBlocker([], [at(2, 0)]))).toBe('cobertura');
  });

  it('flanking needs both in melee reach on opposite sides', () => {
    const target = at(5, 5);
    const reach = { attackerM: 1.5, allyM: 1.5 };
    expect(isFlanking(at(4, 5), at(6, 5), target, reach)).toBe(true);
    expect(isFlanking(at(4, 4), at(6, 6), target, reach)).toBe(true);
    expect(isFlanking(at(4, 5), at(5, 4), target, reach)).toBe(false);
    expect(isFlanking(at(3, 5), at(6, 5), target, reach)).toBe(false);
    expect(isFlanking(at(3, 5), at(6, 5), target, { attackerM: 3, allyM: 1.5 })).toBe(true);
  });

  it('elevation and darkness', () => {
    expect(isElevated(3, 0)).toBe(true);
    expect(isElevated(1, 0)).toBe(false);
    expect(lightLevelAt([0, 1, 0], 'indoor', [])).toBe('claro');
    const lamp = { position: [0, 2, 0] as const, range: 8 };
    expect(lightLevelAt([1, 1, 0], 'night', [lamp])).toBe('claro');
    expect(lightLevelAt([6, 1, 0], 'night', [lamp])).toBe('penumbra');
    expect(lightLevelAt([20, 1, 0], 'night', [lamp])).toBe('escuro');
    expect(camouflageFromLight('escuro', { sense: 'normal', distanceM: 3 })).toBe('total');
    expect(camouflageFromLight('penumbra', { sense: 'penumbra', distanceM: 6 })).toBe('nenhuma');
    expect(camouflageFromLight('escuro', { sense: 'penumbra', distanceM: 6 })).toBe('total');
    expect(camouflageFromLight('escuro', { sense: 'escuro', distanceM: 18 })).toBe('nenhuma');
    expect(camouflageFromLight('escuro', { sense: 'escuro', distanceM: 19.5 })).toBe('total');
    expect(camouflageFromLight('escuro', { sense: 'escuro', distanceM: 3, paranormalDarkness: true })).toBe('total');
  });

  it('summarizes an attack', () => {
    const s = attackSummary({
      melee: false, distanceM: 15, attack: { kind: 'ranged', rangeM: 9 }, cover: 'cobertura',
      flanking: true, elevated: true, camouflage: 'camuflagem', targetEngagedInMelee: true,
    });
    expect(s).toMatchObject({ allowed: true, attackDice: 1, attackBonus: -10, defenseBonus: 5, missChance: 20 });
    expect(attackSummary({ melee: true, distanceM: 1.5, attack: { kind: 'melee', reachM: 1.5 }, cover: 'total', flanking: false, elevated: false, camouflage: 'nenhuma' }).allowed).toBe(false);
  });
});
