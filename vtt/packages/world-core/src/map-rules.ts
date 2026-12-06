/**
 * Map rules of the rulebook (Ordem Paranormal, chapter 4 "Movimentação"/"Situações especiais", table 4.4,
 * table 7.1, Atletismo/Acrobacia, "Queda"), on a grid of 1.5 m squares. Pure functions: the world adapter
 * (map-grid.ts) supplies what blocks, what is difficult terrain and who stands where.
 *
 * Interpretations shared with the 2D board of the site (src/components/tabuleiro): ranges and the ruler count a
 * diagonal square as 1 (Chebyshev); *movement* follows the book: a diagonal step costs double (3 m).
 * Character numbers (deslocamento in meters, weapon range text, conditions) come from the sheet, never from here.
 * Spec: docs/specs/MAP_RULES.md.
 */

export const SQUARE_M = 1.5;

/** Grid square on a floor: [column, row] = floor(x / 1.5), floor(z / 1.5). */
export type Cell = readonly [number, number];
export const cellKey = (c: Cell): string => `${c[0]}:${c[1]}`;
export const cellOf = (x: number, z: number): Cell => [Math.floor(x / SQUARE_M), Math.floor(z / SQUARE_M)];
export const cellCenter = (c: Cell): [number, number] => [(c[0] + 0.5) * SQUARE_M, (c[1] + 0.5) * SQUARE_M];

// ---------------------------------------------------------------- size (table 7.1)

export type SizeCategory = 'minusculo' | 'pequeno' | 'medio' | 'grande' | 'enorme' | 'colossal';

export interface SizeInfo {
  order: number;
  /** Side of the occupied space in squares (3 m → 2×2). */
  squares: number;
  /** Natural reach (melee), meters. */
  reachM: number;
  stealth: number;
  maneuver: number;
  label: string;
}

export const SIZES: Record<SizeCategory, SizeInfo> = {
  minusculo: { order: 0, squares: 1, reachM: 1.5, stealth: 5, maneuver: -5, label: 'Minúsculo' },
  pequeno: { order: 1, squares: 1, reachM: 1.5, stealth: 2, maneuver: -2, label: 'Pequeno' },
  medio: { order: 2, squares: 1, reachM: 1.5, stealth: 0, maneuver: 0, label: 'Médio' },
  grande: { order: 3, squares: 2, reachM: 3, stealth: -2, maneuver: 2, label: 'Grande' },
  enorme: { order: 4, squares: 3, reachM: 4.5, stealth: -5, maneuver: 5, label: 'Enorme' },
  colossal: { order: 5, squares: 6, reachM: 9, stealth: -10, maneuver: 10, label: 'Colossal' },
};

/** Occupied space: top-left cell + side in squares, plus elevation (m) for vertical distance. */
export interface Footprint {
  cell: Cell;
  squares: number;
  elevation?: number;
}

export const footprintCells = (f: Footprint): Cell[] => {
  const out: Cell[] = [];
  for (let dx = 0; dx < f.squares; dx++) for (let dz = 0; dz < f.squares; dz++) out.push([f.cell[0] + dx, f.cell[1] + dz]);
  return out;
};

// ---------------------------------------------------------------- distance and range

/** Squares between two footprints, as the 2D ruler counts them (adjacent = 1, diagonal = 1, vertical included). */
export function squaresBetween(a: Footprint, b: Footprint): number {
  const gap = (a0: number, as: number, b0: number, bs: number) => Math.max(0, b0 - (a0 + as - 1), a0 - (b0 + bs - 1));
  const gx = gap(a.cell[0], a.squares, b.cell[0], b.squares);
  const gz = gap(a.cell[1], a.squares, b.cell[1], b.squares);
  const gy = Math.round(Math.abs((a.elevation ?? 0) - (b.elevation ?? 0)) / SQUARE_M);
  return Math.max(gx, gz, gy);
}

export const metersBetween = (a: Footprint, b: Footprint): number => squaresBetween(a, b) * SQUARE_M;

/** Range categories (weapons and rituals). */
export const RANGE_M = { toque: 1.5, adjacente: 1.5, curto: 9, medio: 18, longo: 36, extremo: 90 } as const;

const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** Meters from the book's range text ("Curto", "Médio", "12m"…); melee without range = adjacent; null = personal. */
export function rangeMeters(text: unknown, melee: boolean): number | null {
  const a = plain(String(text ?? ''));
  for (const [k, m] of Object.entries(RANGE_M)) if (a.startsWith(k)) return m;
  const n = Number(a.replace(',', '.').match(/[\d.]+/)?.[0]);
  if (a.includes('m') && Number.isFinite(n) && n > 0) return n;
  if (!a && melee) return 1.5;
  return null;
}

export type RangeResult = { ok: true; penalty: 0 | -5; note?: string } | { ok: false; reason: string };

/**
 * Ranged attack: free within range, −5 up to double range. A weapon without range thrown: short range at −5.
 * Melee: within the natural reach (size) or the weapon's reach; no double range.
 */
export function rangeCheck(
  distanceM: number,
  attack: { kind: 'ranged'; rangeM: number } | { kind: 'thrown' } | { kind: 'melee'; reachM: number },
): RangeResult {
  if (attack.kind === 'melee')
    return distanceM <= attack.reachM + 1e-9 ? { ok: true, penalty: 0 } : { ok: false, reason: 'Fora do alcance corpo a corpo.' };
  if (attack.kind === 'thrown')
    return distanceM <= RANGE_M.curto + 1e-9 ? { ok: true, penalty: -5, note: 'Arremesso de arma sem alcance' } : { ok: false, reason: 'Arremesso só em alcance curto.' };
  if (distanceM <= attack.rangeM + 1e-9) return { ok: true, penalty: 0 };
  if (distanceM <= attack.rangeM * 2 + 1e-9) return { ok: true, penalty: -5, note: 'Até o dobro do alcance' };
  return { ok: false, reason: 'Além do dobro do alcance.' };
}

// ---------------------------------------------------------------- movement

export interface StepInfo {
  diagonal: boolean;
  difficult: boolean;
  /** Flying/swimming only: moving up or down one square. */
  vertical?: 'up' | 'down';
}

/**
 * Cost in meters of one square: 1.5 m, diagonal ×2 (3 m); difficult terrain ×2. Flying/swimming up costs double
 * (triple in diagonal), down costs half (normal in diagonal).
 */
export function stepCostM(s: StepInfo): number {
  let cost = s.diagonal ? 3 : 1.5;
  if (s.vertical === 'up') cost = s.diagonal ? 4.5 : 3;
  else if (s.vertical === 'down') cost = s.diagonal ? 1.5 : 0.75;
  return s.difficult ? cost * 2 : cost;
}

export interface Occupant {
  id: string;
  footprint: Footprint;
  ally: boolean;
  size: SizeCategory;
  /** Helpless (indefeso) enemies can be crossed. */
  helpless?: boolean;
  /** A prone (caído) enemy counts one size category smaller. */
  prone?: boolean;
}

/**
 * Crossing an occupied square: allies freely; enemies only if helpless or at least three size categories apart
 * (a prone enemy counts one smaller). Acrobacia/atropelar are GM-resolved tests, not automatic.
 */
export function canCrossOccupant(mover: SizeCategory, o: Occupant): boolean {
  if (o.ally || o.helpless) return true;
  const theirs = SIZES[o.size].order - (o.prone ? 1 : 0);
  return Math.abs(SIZES[mover].order - theirs) >= 3;
}

export interface GridRules {
  /** The square can be stood on (inside a known floor, no wall). */
  standable(c: Cell): boolean;
  /** The straight step between two neighbouring squares is open (walls, closed doors). */
  open(from: Cell, to: Cell): boolean;
  difficult(c: Cell): boolean;
  occupants?: Occupant[];
}

export interface Reach {
  costM: number;
  prev?: string;
}

const NEIGHBOURS: Cell[] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/**
 * Squares a creature can reach with `budgetM` meters of movement (one move action = deslocamento), Dijkstra with
 * the book's costs. Multi-square creatures need every square of the footprint free. Squares with someone else
 * can be crossed per `canCrossOccupant` but not ended on. Diagonal steps may not cut a blocked corner.
 */
export function reachable(
  start: Footprint,
  budgetM: number,
  rules: GridRules,
  mover: { id?: string; size: SizeCategory },
): Map<string, Reach> {
  const n = start.squares;
  const occ = new Map<string, Occupant>();
  for (const o of rules.occupants ?? []) if (o.id !== mover.id) for (const c of footprintCells(o.footprint)) occ.set(cellKey(c), o);
  const cellsAt = (c: Cell) => footprintCells({ cell: c, squares: n });
  const enterable = (c: Cell) =>
    cellsAt(c).every((x) => rules.standable(x) && (!occ.has(cellKey(x)) || canCrossOccupant(mover.size, occ.get(cellKey(x))!)));
  const stepOpen = (a: Cell, b: Cell) => {
    // every leading-edge square moves along the same vector; check the corner squares of the footprint
    const d: Cell = [b[0] - a[0], b[1] - a[1]];
    return cellsAt(a).every((x) => {
      const y: Cell = [x[0] + d[0], x[1] + d[1]];
      if (!rules.open(x, y)) return false;
      if (d[0] !== 0 && d[1] !== 0) {
        const s1: Cell = [x[0] + d[0], x[1]];
        const s2: Cell = [x[0], x[1] + d[1]];
        return rules.standable(s1) && rules.standable(s2) && rules.open(x, s1) && rules.open(x, s2);
      }
      return true;
    });
  };

  const best = new Map<string, Reach>([[cellKey(start.cell), { costM: 0 }]]);
  const queue: Array<{ c: Cell; cost: number }> = [{ c: start.cell, cost: 0 }];
  while (queue.length) {
    queue.sort((p, q) => p.cost - q.cost);
    const { c, cost } = queue.shift()!;
    if (cost > (best.get(cellKey(c))?.costM ?? Infinity)) continue;
    for (const d of NEIGHBOURS) {
      const nc: Cell = [c[0] + d[0], c[1] + d[1]];
      if (!enterable(nc) || !stepOpen(c, nc)) continue;
      const difficult = cellsAt(nc).some((x) => rules.difficult(x));
      const next = cost + stepCostM({ diagonal: d[0] !== 0 && d[1] !== 0, difficult });
      if (next > budgetM + 1e-9 || next >= (best.get(cellKey(nc))?.costM ?? Infinity)) continue;
      best.set(cellKey(nc), { costM: next, prev: cellKey(c) });
      queue.push({ c: nc, cost: next });
    }
  }
  // squares where someone else stands can be crossed, not ended on
  for (const k of [...best.keys()]) {
    const [x, z] = k.split(':').map(Number) as [number, number];
    if (k !== cellKey(start.cell) && cellsAt([x, z]).some((q) => occ.has(cellKey(q)))) best.delete(k);
  }
  return best;
}

/** Path (start → goal) from a `reachable` result, or undefined. Crossed-only squares are kept as waypoints. */
export function pathTo(result: Map<string, Reach>, goal: Cell, all?: Map<string, Reach>): Cell[] | undefined {
  const src = all ?? result;
  if (!result.has(cellKey(goal))) return undefined;
  const out: Cell[] = [];
  let k: string | undefined = cellKey(goal);
  while (k) {
    const [x, z] = k.split(':').map(Number) as [number, number];
    out.unshift([x, z]);
    k = src.get(k)?.prev;
  }
  return out;
}

/** Investida: straight line, up to double the deslocamento (at least 3 m), never through difficult terrain. */
export function chargeLimitM(deslocamentoM: number): number {
  return Math.max(3, deslocamentoM * 2);
}

/** Corrida (Atletismo): squares = deslocamento in squares + test result; straight line, no difficult terrain. */
export function runDistanceM(deslocamentoM: number, testResult: number): number {
  return (Math.floor(deslocamentoM / SQUARE_M + 1e-9) + Math.max(0, testResult)) * SQUARE_M;
}

/** Straight-line moves (investida, corrida): every square on the line must be enterable and not difficult. */
export function straightLineCells(from: Cell, to: Cell): Cell[] {
  const dx = to[0] - from[0];
  const dz = to[1] - from[1];
  const steps = Math.max(Math.abs(dx), Math.abs(dz));
  const out: Cell[] = [];
  for (let i = 1; i <= steps; i++) out.push([from[0] + Math.round((dx * i) / steps), from[1] + Math.round((dz * i) / steps)]);
  return out;
}

export function straightMoveError(from: Cell, to: Cell, limitM: number, rules: GridRules): string | undefined {
  const cells = straightLineCells(from, to);
  let cost = 0;
  let prev = from;
  for (const c of cells) {
    if (!rules.standable(c) || !rules.open(prev, c)) return 'O caminho em linha reta está bloqueado.';
    if (rules.difficult(c)) return 'Não é possível em terreno difícil.';
    cost += stepCostM({ diagonal: c[0] !== prev[0] && c[1] !== prev[1], difficult: false });
    prev = c;
  }
  return cost > limitM + 1e-9 ? 'Distância maior que o permitido.' : undefined;
}

/** Escalar / natação: half the deslocamento on a success (escalar with −O: the full deslocamento). */
export const climbOrSwimM = (deslocamentoM: number, fullWithPenalty = false) =>
  fullWithPenalty ? deslocamentoM : Math.floor(deslocamentoM / 2 / SQUARE_M + 1e-9) * SQUARE_M;

/** Saltar: long jump DT 5 per 1.5 m, high jump DT 15 per 1.5 m; +5 without 6 m of run-up. */
export function jumpDT(kind: 'longo' | 'altura', meters: number, runUpM: number): number {
  const squares = Math.ceil(meters / SQUARE_M - 1e-9);
  return squares * (kind === 'longo' ? 5 : 15) + (runUpM < 6 ? 5 : 0);
}

/** Queda: 1d6 impact per 1.5 m, max 40d6 (60 m); into water −6 m (−4d6). Returns the number of d6. */
export function fallDice(heightM: number, intoWater = false): number {
  const dice = Math.min(40, Math.floor(heightM / SQUARE_M + 1e-9));
  return Math.max(0, dice - (intoWater ? 4 : 0));
}

// ---------------------------------------------------------------- cover, flanking, elevation

type P2 = readonly [number, number];

/** True when the segment passes through the *interior* of the square (touching an edge or corner does not count). */
export function segmentCrossesSquare(a: P2, b: P2, c: Cell, eps = 1e-6): boolean {
  const x0 = c[0] * SQUARE_M + eps;
  const x1 = (c[0] + 1) * SQUARE_M - eps;
  const z0 = c[1] * SQUARE_M + eps;
  const z1 = (c[1] + 1) * SQUARE_M - eps;
  let t0 = 0;
  let t1 = 1;
  const d = [b[0] - a[0], b[1] - a[1]];
  const clip = (p: number, q: number) => {
    if (Math.abs(p) < 1e-12) return q >= 0;
    const r = q / p;
    if (p < 0) {
      if (r > t1) return false;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return false;
      if (r < t1) t1 = r;
    }
    return true;
  };
  return (
    clip(-d[0]!, a[0] - x0) && clip(d[0]!, x1 - a[0]) && clip(-d[1]!, a[1] - z0) && clip(d[1]!, z1 - a[1]) && t0 < t1
  );
}

const corners = (f: Footprint): P2[] => {
  const x0 = f.cell[0] * SQUARE_M;
  const z0 = f.cell[1] * SQUARE_M;
  const s = f.squares * SQUARE_M;
  return [[x0, z0], [x0 + s, z0], [x0, z0 + s], [x0 + s, z0 + s]];
};

export type CoverLevel = 'nenhuma' | 'cobertura' | 'total';

/**
 * Cobertura: attacker and target each pick a corner of their squares; a line interrupted by an obstacle or a
 * creature gives cover (+5 Defesa). So: no cover only if some attacker corner sees *every* target corner; total
 * cover (cannot be targeted) when no attacker corner sees *any* target corner. `blocked(a, b)` says whether a
 * segment crosses an obstacle/creature interior (lines along an obstacle or touching its tip do not count).
 */
export function coverBetween(attacker: Footprint, target: Footprint, blocked: (a: P2, b: P2) => boolean): CoverLevel {
  let seesAny = false;
  for (const a of corners(attacker)) {
    const clear = corners(target).map((t) => !blocked(a, t));
    if (clear.every(Boolean)) return 'nenhuma';
    if (clear.some(Boolean)) seesAny = true;
  }
  return seesAny ? 'cobertura' : 'total';
}

/** Segment test against blocking squares plus other creatures' squares (attacker/target excluded). */
export function gridBlocker(blockedCells: Iterable<Cell>, creatures: Footprint[] = []): (a: P2, b: P2) => boolean {
  const set = new Set([...blockedCells, ...creatures.flatMap(footprintCells)].map(cellKey));
  const has = (x: number, z: number) => set.has(`${x}:${z}`);
  return (a, b) => {
    // Split the segment at every grid line and test the middle of each piece: inside a blocked square, or running
    // along the edge *between two* blocked squares (through a wall), blocks; along an outer edge or a tip does not.
    const ts = [0, 1];
    for (const axis of [0, 1] as const) {
      const lo = Math.min(a[axis], b[axis]);
      const hi = Math.max(a[axis], b[axis]);
      const d = b[axis] - a[axis];
      if (Math.abs(d) < 1e-12) continue;
      for (let k = Math.ceil(lo / SQUARE_M); k * SQUARE_M <= hi; k++) ts.push((k * SQUARE_M - a[axis]) / d);
    }
    ts.sort((p, q) => p - q);
    for (let i = 1; i < ts.length; i++) {
      if (ts[i]! - ts[i - 1]! < 1e-9) continue;
      const t = (ts[i]! + ts[i - 1]!) / 2;
      const x = (a[0] + (b[0] - a[0]) * t) / SQUARE_M;
      const z = (a[1] + (b[1] - a[1]) * t) / SQUARE_M;
      const onX = Math.abs(x - Math.round(x)) < 1e-9;
      const onZ = Math.abs(z - Math.round(z)) < 1e-9;
      if (onX && onZ) continue;
      if (onX) {
        if (has(Math.round(x) - 1, Math.floor(z)) && has(Math.round(x), Math.floor(z))) return true;
      } else if (onZ) {
        if (has(Math.floor(x), Math.round(z) - 1) && has(Math.floor(x), Math.round(z))) return true;
      } else if (has(Math.floor(x), Math.floor(z))) return true;
    }
    return false;
  };
}

const center = (f: Footprint): P2 => [(f.cell[0] + f.squares / 2) * SQUARE_M, (f.cell[1] + f.squares / 2) * SQUARE_M];

/**
 * Flanquear (melee only): attacker and an ally both threaten the target in melee and stand on opposite sides of it
 * (the target is between them). Grants +O on melee attacks for both.
 */
export function isFlanking(attacker: Footprint, ally: Footprint, target: Footprint, reach: { attackerM: number; allyM: number }): boolean {
  if (metersBetween(attacker, target) > reach.attackerM + 1e-9 || metersBetween(ally, target) > reach.allyM + 1e-9) return false;
  const [ax, az] = center(attacker);
  const [bx, bz] = center(ally);
  const x0 = target.cell[0] * SQUARE_M;
  const z0 = target.cell[1] * SQUARE_M;
  const x1 = x0 + target.squares * SQUARE_M;
  const z1 = z0 + target.squares * SQUARE_M;
  const oppositeX = (ax <= x0 && bx >= x1) || (bx <= x0 && ax >= x1);
  const oppositeZ = (az <= z0 && bz >= z1) || (bz <= z0 && az >= z1);
  const insideX = (v: number) => v > x0 && v < x1;
  const insideZ = (v: number) => v > z0 && v < z1;
  // opposite faces (same row/column band) or opposite corners
  return (oppositeX && (oppositeZ || (insideZ(az) && insideZ(bz)))) || (oppositeZ && insideX(ax) && insideX(bx));
}

/** Posição elevada (+O): attacker at least one square (1.5 m) above the target. Table interpretation; GM decides. */
export const isElevated = (attackerElevationM: number, targetElevationM: number) => attackerElevationM - targetElevationM >= SQUARE_M - 1e-9;

// ---------------------------------------------------------------- light, senses and camouflage

export type LightLevel = 'claro' | 'penumbra' | 'escuro';
export type Sense = 'normal' | 'penumbra' | 'escuro';

/**
 * Camuflagem from darkness: penumbra → camuflagem (20 % miss), escuro → camuflagem total (50 %).
 * Visão na penumbra: within short range (9 m) ignores camuflagem but not total. Visão no escuro: within medium
 * range (18 m) ignores both. Paranormal darkness is not seen through by either.
 */
export function camouflageFromLight(level: LightLevel, viewer: { sense: Sense; distanceM: number; paranormalDarkness?: boolean }): 'nenhuma' | 'camuflagem' | 'total' {
  if (level === 'claro') return 'nenhuma';
  const base = level === 'penumbra' ? 'camuflagem' : 'total';
  if (viewer.paranormalDarkness) return base;
  if (viewer.sense === 'escuro' && viewer.distanceM <= RANGE_M.medio + 1e-9) return 'nenhuma';
  if (viewer.sense === 'penumbra' && viewer.distanceM <= RANGE_M.curto + 1e-9 && base === 'camuflagem') return 'nenhuma';
  return base;
}

/** Miss chance on the d10 rolled with the attack: camuflagem 1–2 (20 %), total 1–5 (50 %). */
export const MISS_CHANCE = { nenhuma: 0, camuflagem: 20, total: 50 } as const;

export interface PointLight {
  position: readonly [number, number, number];
  range: number;
}

/**
 * Light level at a point from the scene preset and lights that are on: outdoor (day) and indoor presets are lit;
 * at night a point is lit within half of a light's range, in penumbra up to its range, otherwise dark.
 * Walls are not traced (rooms are already masked in the renderer); the GM can override per scene.
 */
export function lightLevelAt(p: readonly [number, number, number], preset: 'outdoor' | 'indoor' | 'night', lights: PointLight[]): LightLevel {
  if (preset !== 'night') return 'claro';
  let level: LightLevel = 'escuro';
  for (const l of lights) {
    const d = Math.hypot(p[0] - l.position[0], p[1] - l.position[1], p[2] - l.position[2]);
    if (d <= l.range / 2) return 'claro';
    if (d <= l.range) level = 'penumbra';
  }
  return level;
}

// ---------------------------------------------------------------- situational modifiers (table 4.4)

export interface Situation {
  id: string;
  label: string;
  /** Attack dice modifier (O = one die) or numeric bonus, as printed. */
  attack?: string;
  defense?: string;
}

export const ATTACKER_SITUATIONS: Situation[] = [
  { id: 'caido', label: 'Caído', attack: '–OO' },
  { id: 'cego', label: 'Cego', attack: '50% de chance de falha' },
  { id: 'elevado', label: 'Em posição elevada', attack: '+O' },
  { id: 'flanqueando', label: 'Flanqueando o alvo (só corpo a corpo)', attack: '+O' },
  { id: 'invisivel', label: 'Invisível (não contra alvos cegos)', attack: '+OO' },
  { id: 'ofuscado', label: 'Ofuscado', attack: '–O' },
];

export const TARGET_SITUATIONS: Situation[] = [
  { id: 'caido', label: 'Caído', defense: '–5 contra corpo a corpo, +5 contra distância' },
  { id: 'cego', label: 'Cego', defense: '–5' },
  { id: 'desprevenido', label: 'Desprevenido', defense: '–5' },
  { id: 'camuflagem', label: 'Sob camuflagem', defense: '20% de chance de falha' },
  { id: 'camuflagem-total', label: 'Sob camuflagem total', defense: '50% de chance de falha' },
  { id: 'cobertura', label: 'Sob cobertura', defense: '+5' },
  { id: 'cobertura-total', label: 'Sob cobertura total', defense: 'Não pode ser atacado' },
];

/** Shooting into melee: −5 on Pontaria against a target engaged in melee (Mirar removes it). */
export const RANGED_INTO_MELEE_PENALTY = -5;

export interface AttackContext {
  melee: boolean;
  distanceM: number;
  attack: Parameters<typeof rangeCheck>[1];
  cover: CoverLevel;
  flanking: boolean;
  elevated: boolean;
  camouflage: 'nenhuma' | 'camuflagem' | 'total';
  targetEngagedInMelee?: boolean;
}

/** Everything the map can tell about an attack; the sheet/GM applies it to the roll. */
export function attackSummary(ctx: AttackContext): { allowed: boolean; reasons: string[]; attackDice: number; attackBonus: number; defenseBonus: number; missChance: number } {
  const reasons: string[] = [];
  const range = rangeCheck(ctx.distanceM, ctx.attack);
  if (!range.ok) return { allowed: false, reasons: [range.reason], attackDice: 0, attackBonus: 0, defenseBonus: 0, missChance: 0 };
  if (ctx.cover === 'total') return { allowed: false, reasons: ['Alvo sob cobertura total.'], attackDice: 0, attackBonus: 0, defenseBonus: 0, missChance: 0 };
  let attackDice = 0;
  let attackBonus: number = range.penalty;
  if (range.penalty) reasons.push(`${range.note ?? 'Alcance'}: –5`);
  if (ctx.flanking && ctx.melee) {
    attackDice += 1;
    reasons.push('Flanqueando: +O');
  }
  if (ctx.elevated) {
    attackDice += 1;
    reasons.push('Posição elevada: +O');
  }
  if (!ctx.melee && ctx.targetEngagedInMelee) {
    attackBonus += RANGED_INTO_MELEE_PENALTY;
    reasons.push('Alvo em corpo a corpo: –5 (Mirar anula)');
  }
  const defenseBonus = ctx.cover === 'cobertura' ? 5 : 0;
  if (defenseBonus) reasons.push('Cobertura: +5 na Defesa');
  const missChance = MISS_CHANCE[ctx.camouflage];
  if (missChance) reasons.push(`Camuflagem: ${missChance}% de falha`);
  return { allowed: true, reasons, attackDice, attackBonus, defenseBonus, missChance };
}
