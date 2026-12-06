import type { WorldState } from './model.js';

export interface ValidationIssue {
  entityId?: string;
  code: 'MISSING_PARENT' | 'MISSING_FLOOR' | 'MISSING_REGION' | 'BAD_LIGHT' | 'BAD_SLOT' | 'CYCLE' | 'ID_MISMATCH' | 'MISSING_COVER';
  message: string;
}

/** Structural integrity checks: containment, references, hierarchy cycles. */
export function validateWorld(state: WorldState): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const floorIds = new Set(state.floors.map((f) => f.id));

  for (const [key, e] of Object.entries(state.entities)) {
    if (key !== e.id) issues.push({ entityId: key, code: 'ID_MISMATCH', message: `Key ${key} != id ${e.id}` });
    if (!floorIds.has(e.floorId)) issues.push({ entityId: e.id, code: 'MISSING_FLOOR', message: `Unknown floor ${e.floorId}` });
    const light = e.components.light;
    const lightOk =
      !light ||
      (light.intensity >= 0 &&
        light.intensity <= 100 &&
        light.range > 0 &&
        light.range <= 50 &&
        light.height >= 0 &&
        light.height <= 20 &&
        /^#[0-9a-f]{6}$/i.test(light.color) &&
        (light.angle === undefined || (light.angle >= 5 && light.angle <= 80)) &&
        (light.pitch === undefined || (light.pitch >= -90 && light.pitch <= 90)));
    if (!lightOk) {
      issues.push({ entityId: e.id, code: 'BAD_LIGHT', message: 'Light needs #rrggbb color, intensity 0–100, range 0–50 m, height 0–20 m, angle 5–80°, pitch ±90°' });
    }
    if (e.regionId && !state.regions[e.regionId]) {
      issues.push({ entityId: e.id, code: 'MISSING_REGION', message: `Unknown region ${e.regionId}` });
    }
    for (const coverId of e.components.container?.coveredBy ?? []) {
      if (!state.entities[coverId]?.components.openable) {
        issues.push({ entityId: e.id, code: 'MISSING_COVER', message: `Cover ${coverId} missing or not openable` });
      }
    }
    if (e.parentId !== null) {
      const parent = state.entities[e.parentId];
      if (!parent) {
        issues.push({ entityId: e.id, code: 'MISSING_PARENT', message: `Unknown parent ${e.parentId}` });
      } else if (e.slot !== undefined && !parent.components.container?.slots.includes(e.slot)) {
        issues.push({ entityId: e.id, code: 'BAD_SLOT', message: `Parent ${parent.id} has no slot ${e.slot}` });
      }
    } else if (e.slot !== undefined) {
      issues.push({ entityId: e.id, code: 'BAD_SLOT', message: 'Root entity cannot have a slot' });
    }
  }

  for (const start of Object.values(state.entities)) {
    const seen = new Set<string>();
    let cur: string | null = start.id;
    while (cur !== null) {
      if (seen.has(cur)) {
        issues.push({ entityId: start.id, code: 'CYCLE', message: 'Parent cycle detected' });
        break;
      }
      seen.add(cur);
      cur = state.entities[cur]?.parentId ?? null;
    }
  }
  return issues;
}
