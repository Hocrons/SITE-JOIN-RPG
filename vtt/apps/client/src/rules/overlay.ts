import {
  attackSummary,
  camouflageFromLight,
  cellKey,
  coverBetween,
  footprintOf,
  footprintCells,
  gridBlocker,
  gridRulesFor,
  isElevated,
  isFlanking,
  lightAt,
  metersBetween,
  reachable,
  sideOf,
  sizeOf,
  SIZES,
  squaresBetween,
  type Cell,
  type Entity,
  type Footprint,
  type ProjectedEntity,
  type ProjectedWorld,
  type Viewer,
  type WorldState,
} from '@vtt/world-core';
import { PARATUS_SYSTEM, type Sheet, type SheetAttack } from '../session/paratus-sheets';

/**
 * Book map rules for the UI (docs/specs/MAP_RULES.md), computed on the viewer's own projection — the overlays can
 * only use what the viewer already knows. The server stays the authority for anything enforced.
 */

export const DEFAULT_DESLOCAMENTO_M = 9;

const asState = (w: ProjectedWorld) => w as unknown as WorldState;
const asEntity = (e: ProjectedEntity) => e as unknown as Entity;

export function sheetOf(e: ProjectedEntity, sheets: Record<string, Sheet>): Sheet | undefined {
  return e.externalCharacterRef?.system === PARATUS_SYSTEM ? sheets[e.externalCharacterRef.id] : undefined;
}

export interface OverlayCell {
  cell: Cell;
  /** 1 = one move action, 2 = two move actions (a standard action spent moving), 'difficult' = slow terrain. */
  band: 1 | 2 | 'difficult';
}

export interface OverlayRing {
  /** Square outline in floor-local meters: [x0, z0, x1, z1]. */
  rect: [number, number, number, number];
  kind: 'range' | 'double';
}

export interface RulesOverlay {
  floorId: string;
  cells: OverlayCell[];
  rings: OverlayRing[];
  ruler?: { from: [number, number]; to: [number, number] };
}

/** Squares reachable with one and with two move actions (2× deslocamento), with the book's costs. */
export function movementOverlay(world: ProjectedWorld, viewer: Viewer, mover: ProjectedEntity, deslocamentoM: number, spentM = 0): OverlayCell[] {
  const state = asState(world);
  const entity = asEntity(mover);
  const rules = gridRulesFor(state, viewer, mover.floorId, entity, { projected: true });
  const start = footprintOf(state, entity);
  const reach = reachable(start, Math.max(0, deslocamentoM * 2 - spentM), rules, { id: mover.id, size: sizeOf(entity) });
  const out: OverlayCell[] = [];
  for (const [k, r] of reach) {
    if (k === cellKey(start.cell)) continue;
    const [x, z] = k.split(':').map(Number) as [number, number];
    out.push({ cell: [x, z], band: rules.difficult([x, z]) ? 'difficult' : r.costM + spentM <= deslocamentoM + 1e-9 ? 1 : 2 });
  }
  return out;
}

/** Range as the 2D board draws it: a square (diagonal counts 1) around the footprint; ranged also at double. */
export function rangeOverlay(world: ProjectedWorld, attacker: ProjectedEntity, attack: Pick<SheetAttack, 'alcanceM' | 'corpoACorpo'>): OverlayRing[] {
  const f = footprintOf(asState(world), asEntity(attacker));
  const reach = attack.corpoACorpo ? Math.max(attack.alcanceM ?? 1.5, SIZES[sizeOf(asEntity(attacker))].reachM) : attack.alcanceM;
  if (reach == null) return [];
  const ring = (meters: number, kind: OverlayRing['kind']): OverlayRing => {
    const n = Math.round(meters / 1.5);
    return { rect: [(f.cell[0] - n) * 1.5, (f.cell[1] - n) * 1.5, (f.cell[0] + f.squares + n) * 1.5, (f.cell[1] + f.squares + n) * 1.5], kind };
  };
  return attack.corpoACorpo ? [ring(reach, 'range')] : [ring(reach, 'range'), ring(reach * 2, 'double')];
}

/** Combat line for the panel: whose turn, and the meters left for `character` (MAP-3, enforced by the server). */
export function combatStatus(world: ProjectedWorld, character: ProjectedEntity | undefined, fallbackDeslocM: number): { text: string; myTurn: boolean; deslocM: number; spentM: number } | null {
  const c = world.combat;
  if (!c?.active) return null;
  const ref = character?.externalCharacterRef?.id;
  const myTurn = !!ref && ref === c.turnRef;
  const turnName = Object.values(world.entities).find((e) => e.externalCharacterRef?.id === c.turnRef && e.kind === 'character')?.name;
  const deslocM = (ref ? c.deslocamentoM[ref] : undefined) ?? fallbackDeslocM;
  const spentM = (character && c.spentM[character.id]) ?? 0;
  const who = c.turnRef ? (turnName ? `vez de ${turnName}` : 'vez de alguém fora do mapa') : 'aguardando o turno';
  const left = myTurn ? ` · restam ${Math.max(0, deslocM * 2 - spentM).toLocaleString('pt-BR')} m neste turno` : '';
  return { text: `Combate — rodada ${c.round}, ${who}${left}.`, myTurn, deslocM, spentM };
}

export function rulerText(from: [number, number], to: [number, number]): string {
  const a: Footprint = { cell: [Math.floor(from[0] / 1.5), Math.floor(from[1] / 1.5)], squares: 1 };
  const b: Footprint = { cell: [Math.floor(to[0] / 1.5), Math.floor(to[1] / 1.5)], squares: 1 };
  const q = squaresBetween(a, b);
  return `${q} ${q === 1 ? 'quadrado' : 'quadrados'} · ${(q * 1.5).toLocaleString('pt-BR')} m`;
}

const CROSSABLE = /indefes|inconscien|paralisad/i;
const PRONE = /ca[ií]do/i;

/** Everything the map can say about attacking `target` with `attack` (lines in pt-BR for the panel). */
export function targetReport(
  world: ProjectedWorld,
  viewer: Viewer,
  attacker: ProjectedEntity,
  target: ProjectedEntity,
  attack: Pick<SheetAttack, 'alcanceM' | 'corpoACorpo' | 'nome'> | null,
  sheets: Record<string, Sheet>,
): { lines: string[]; allowed: boolean } {
  const state = asState(world);
  const a = asEntity(attacker);
  const t = asEntity(target);
  const fa = footprintOf(state, a);
  const ft = footprintOf(state, t);
  const distance = metersBetween(fa, ft);
  const sq = Math.round(distance / 1.5);
  const lines = [`Distância: ${sq} ${sq === 1 ? 'quadrado' : 'quadrados'} · ${distance.toLocaleString('pt-BR')} m`];
  if (attacker.floorId !== target.floorId) {
    lines.push('Em outro andar: o mestre decide se há linha de visão.');
    return { lines, allowed: false };
  }

  // obstacles: squares the attacker cannot stand on (walls), plus other creatures
  const rules = gridRulesFor(state, viewer, attacker.floorId, a, { projected: true });
  const others = Object.values(world.entities).filter(
    (e) => e.kind === 'character' && !e.parentId && e.floorId === attacker.floorId && e.id !== attacker.id && e.id !== target.id,
  );
  const x0 = Math.min(fa.cell[0], ft.cell[0]) - 1;
  const x1 = Math.max(fa.cell[0] + fa.squares, ft.cell[0] + ft.squares) + 1;
  const z0 = Math.min(fa.cell[1], ft.cell[1]) - 1;
  const z1 = Math.max(fa.cell[1] + fa.squares, ft.cell[1] + ft.squares) + 1;
  const walls: Cell[] = [];
  const mine = new Set([...footprintCells(fa), ...footprintCells(ft)].map(cellKey));
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) if (!mine.has(`${x}:${z}`) && !rules.standable([x, z])) walls.push([x, z]);
  const cover = coverBetween(fa, ft, gridBlocker(walls, others.map((e) => footprintOf(state, asEntity(e)))));

  const reachM = SIZES[sizeOf(a)].reachM;
  const flanking =
    !!attack?.corpoACorpo &&
    others.some((o) => sideOf(asEntity(o)) === sideOf(a) && isFlanking(fa, footprintOf(state, asEntity(o)), ft, { attackerM: Math.max(reachM, attack.alcanceM ?? 0), allyM: SIZES[sizeOf(asEntity(o))].reachM }));
  const elevated = isElevated(fa.elevation ?? 0, ft.elevation ?? 0);
  const camouflage = camouflageFromLight(lightAt(state, viewer, t, { projected: true }), { sense: a.components.creature?.sense ?? 'normal', distanceM: distance });
  const engaged = others.some((o) => sideOf(asEntity(o)) !== sideOf(t) && metersBetween(footprintOf(state, asEntity(o)), ft) <= SIZES[sizeOf(asEntity(o))].reachM);

  if (!attack) {
    lines.push(cover === 'nenhuma' ? 'Sem cobertura.' : cover === 'cobertura' ? 'Alvo com cobertura: +5 na Defesa.' : 'Alvo com cobertura total: não pode ser atacado.');
    return { lines, allowed: cover !== 'total' };
  }
  const kind = attack.corpoACorpo
    ? { kind: 'melee' as const, reachM: Math.max(reachM, attack.alcanceM ?? 1.5) }
    : attack.alcanceM == null
      ? { kind: 'thrown' as const }
      : { kind: 'ranged' as const, rangeM: attack.alcanceM };
  const s = attackSummary({ melee: attack.corpoACorpo, distanceM: distance, attack: kind, cover, flanking, elevated, camouflage, targetEngagedInMelee: engaged });
  lines.push(...(s.reasons.length ? s.reasons : ['Sem modificadores do mapa.']));
  if (s.allowed) {
    const dice = s.attackDice ? `+${'O'.repeat(s.attackDice)} ` : '';
    const bonus = s.attackBonus ? `${s.attackBonus} ` : '';
    if (dice || bonus) lines.push(`No teste de ataque: ${dice}${bonus}`.trim());
  }
  const targetSheet = sheetOf(target, sheets);
  if (targetSheet?.condicoes.some((c) => PRONE.test(c))) lines.push(attack.corpoACorpo ? 'Alvo caído: –5 na Defesa (corpo a corpo).' : 'Alvo caído: +5 na Defesa (à distância).');
  if (targetSheet?.condicoes.some((c) => CROSSABLE.test(c))) lines.push('Alvo indefeso.');
  return { lines, allowed: s.allowed };
}
