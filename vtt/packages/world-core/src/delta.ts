import type { CombatState, EntityId, Floor } from './model.js';
import type { ProjectedEntity, ProjectedRegion, ProjectedWorld } from './projection.js';

/** Difference between two projections of the same viewer. Computed server-side per viewer (ADR-0002). */
export interface WorldDelta {
  fromRevision: number;
  toRevision: number;
  upserts: ProjectedEntity[];
  removes: EntityId[];
  regionUpserts: ProjectedRegion[];
  regionRemoves: string[];
  floors?: Floor[];
  /** Present when the combat projection changed; null = combat removed. */
  combat?: CombatState | null;
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

export function diffProjections(prev: ProjectedWorld, next: ProjectedWorld): WorldDelta {
  const upserts: ProjectedEntity[] = [];
  const removes: EntityId[] = [];
  for (const [id, e] of Object.entries(next.entities)) {
    const before = prev.entities[id];
    if (!before || !same(before, e)) upserts.push(e);
  }
  for (const id of Object.keys(prev.entities)) if (!next.entities[id]) removes.push(id);

  const regionUpserts: ProjectedRegion[] = [];
  const regionRemoves: string[] = [];
  for (const [id, r] of Object.entries(next.regions)) {
    const before = prev.regions[id];
    if (!before || !same(before, r)) regionUpserts.push(r);
  }
  for (const id of Object.keys(prev.regions)) if (!next.regions[id]) regionRemoves.push(id);

  const delta: WorldDelta = { fromRevision: prev.revision, toRevision: next.revision, upserts, removes, regionUpserts, regionRemoves };
  if (!same(prev.floors, next.floors)) delta.floors = next.floors;
  if (!same(prev.combat ?? null, next.combat ?? null)) delta.combat = next.combat ?? null;
  return delta;
}

export function isEmptyDelta(d: WorldDelta): boolean {
  return d.upserts.length === 0 && d.removes.length === 0 && d.regionUpserts.length === 0 && d.regionRemoves.length === 0 && !d.floors && d.combat === undefined;
}

/** Client-side application of a delta. Pure. */
export function applyDelta(world: ProjectedWorld, delta: WorldDelta): ProjectedWorld {
  const entities = { ...world.entities };
  for (const id of delta.removes) delete entities[id];
  for (const e of delta.upserts) entities[e.id] = e;
  const regions = { ...world.regions };
  for (const id of delta.regionRemoves) delete regions[id];
  for (const r of delta.regionUpserts) regions[r.id] = r;
  const next: ProjectedWorld = { ...world, revision: delta.toRevision, entities, regions, floors: delta.floors ?? world.floors };
  if (delta.combat === null) delete next.combat;
  else if (delta.combat) next.combat = delta.combat;
  return next;
}
