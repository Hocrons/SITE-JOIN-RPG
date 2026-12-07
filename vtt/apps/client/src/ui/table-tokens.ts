import type { ProjectedWorld } from '@vtt/world-core';

/** "Na mesa" (UI-1e): tokens on the map, from the projected state only. */
export type TokenGroup = 'pc' | 'npc' | 'creature';
export type TokenFilter = 'all' | TokenGroup | 'hidden';

export interface TableToken {
  id: string;
  name: string;
  group: TokenGroup;
  hidden: boolean;
  floorId: string;
  floorName: string;
}

export function tokenGroup(e: ProjectedWorld['entities'][string]): TokenGroup {
  if (e.controlledBy?.length) return 'pc';
  if (e.visual?.kind === 'procedural' && e.visual.shape === 'creature') return 'creature';
  return 'npc';
}

export function tableTokens(world: ProjectedWorld): TableToken[] {
  const floorName = new Map(world.floors.map((f) => [f.id, f.name]));
  return Object.values(world.entities)
    .filter((e) => e.kind === 'character' && e.parentId === null)
    .map((e) => ({ id: e.id, name: e.name, group: tokenGroup(e), hidden: !!e.gm?.hidden, floorId: e.floorId, floorName: floorName.get(e.floorId) ?? '' }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

export const filterTokens = (tokens: TableToken[], f: TokenFilter): TableToken[] =>
  f === 'all' ? tokens : f === 'hidden' ? tokens.filter((x) => x.hidden) : tokens.filter((x) => x.group === f);

/**
 * Players a region can be revealed to: the users who control a token here (named after it) and the people online,
 * minus the viewer (the GM).
 */
export function tablePlayers(world: ProjectedWorld, presence: Array<{ userId: string; name: string }>): Array<{ userId: string; name: string }> {
  const out = new Map<string, string>();
  for (const e of Object.values(world.entities)) {
    if (e.kind !== 'character' || e.parentId !== null) continue;
    for (const u of e.controlledBy ?? []) if (!out.has(u)) out.set(u, e.name);
  }
  for (const p of presence) out.set(p.userId, p.name);
  out.delete(world.viewer.userId);
  return [...out].map(([userId, name]) => ({ userId, name })).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

/** Fresh VTT-owned id for a token placed live (never a sheet id, ADR / TABLETOP_INTEGRATION). */
export const newTokenId = (kind: 'character' | 'creature', rand: () => string = () => crypto.randomUUID().slice(0, 8)) => `${kind === 'creature' ? 'criatura' : 'personagem'}-${rand()}`;
